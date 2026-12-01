import dotenv from "dotenv";
// load environment variables
dotenv.config();
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import cron from "node-cron";
// create instance of express app
const app = express();

app.use(helmet()); // Help secure Express apps by setting HTTP response headers

// enable cors for selected origin and allow credentials
app.use(
  cors({
    origin: process.env.FRONTEND_URL ?? "http://localhost:5173",
    credentials: true,
  }),
);

app.set("trust proxy", 1);

/*
 * rate limits (per IP, 15 min windows)
 * - general: generous, the app pages + polls (notifications) + paginates
 * - auth: strict, slows down password guessing
 * - AI quiz generation: strict, every call costs Gemini quota
 */
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 1000, // requests per IP
  standardHeaders: true,
  legacyHeaders: false,
});
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many attempts, try again later" },
});
const aiLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "AI quiz limit reached, try again later" },
});

// apply rate limiting middleware to all requests
app.use(limiter);
app.use("/api/v1/user/auth", authLimiter);
app.use("/api/v1/quiz/createAiQuiz", aiLimiter);

// parse json bodies with a size limit of 10kb
app.use(express.json({ limit: "10kb" }));
// parse url-encoded bodies
app.use(express.urlencoded({ extended: true }));
// parse cookies from client requests
app.use(cookieParser());

// make sure prisma is connected
import { prisma } from "@repo/database";
import { isImagePresent } from "./utils/imageGeneration";
import { ensureSystemUser } from "./utils/systemUser";
import { runWeeklyArenaJob } from "./utils/arenaGenerator";
import { updateLeagues } from "./models/league.model";
const logLeagueError = (err: unknown) =>
  console.error("[leagues] league update failed:", err);

// set ARENA_JOBS=off to stop the weekly AI arena generation (e.g. local dev)
const arenaJobsEnabled = process.env.ARENA_JOBS !== "off";
const logArenaError = (err: unknown) =>
  console.error("[arenas] weekly arena job failed:", err);
async function testPrismaConnection() {
  try {
    await prisma.$queryRaw`SELECT 1;`;
    await ensureSystemUser(); // owner of auto-generated arena quizzes
    console.log("prisma connected successfully");
    await isImagePresent();
    // make sure every user has a league (first assignment is silent)
    await updateLeagues().catch(logLeagueError);
    // catch up if this week's arenas are missing (e.g. server was down on Monday)
    if (arenaJobsEnabled) runWeeklyArenaJob().catch(logArenaError);
  } catch (error) {
    console.error("prisma connection failed:", error);
  }
}
testPrismaConnection();

// user-related routes like login, logout, signup etc
import userRoutes from "./routes/user.route";
app.use("/api/v1/user", userRoutes);

// quiz related routes like create,get,save and delete quizzes
import quizRoutes from "./routes/quiz.route";
app.use("/api/v1/quiz", quizRoutes);

// weekly featured arenas
import arenaRoutes from "./routes/arena.route";
app.use("/api/v1/arena", arenaRoutes);

// notification bell
import notificationRoutes from "./routes/notification.route";
app.use("/api/v1/notifications", notificationRoutes);

// creator leagues
import leagueRoutes from "./routes/league.route";
app.use("/api/v1/league", leagueRoutes);

// read-only routes that don't need login (public profile)
import publicRoutes from "./routes/public.route";
app.use("/api/v1/public", publicRoutes);

// application error handler
import errorMiddleware from "./middleware/error.middleware";
app.use(errorMiddleware); // handle application error

// start server on 3000
app.listen(3000, () => {
  // schedule cleanup to run daily at 3 AM
  cron.schedule("0 3 * * *", async () => {
    console.log("Running scheduled thumbnails generation...");
    await isImagePresent();
    // promotions / demotions (+ notifications)
    await updateLeagues().catch(logLeagueError);
    // retry: finishes a week whose arenas only partly generated
    if (arenaJobsEnabled) await runWeeklyArenaJob().catch(logArenaError);
  });

  // new Featured Arenas every Monday shortly after midnight
  if (arenaJobsEnabled) {
    cron.schedule("5 0 * * 1", () => {
      runWeeklyArenaJob().catch(logArenaError);
    });
  }
});
