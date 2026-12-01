import { Request, Response } from "express"; // import type of Request and Response from express
import { prisma } from "@repo/database";
import ApiError from "../utils/customError"; // import custom ApiError class
import { paginated, parseListQuery } from "../utils/pagination";
import { quizFormValidation } from "../validations/quizForm.validation";
import {
  decorateQuizCards,
  findLibraryQuizzes,
  LIBRARY_SORTS,
  quizCardSelect,
} from "../models/library.model";
import { getAccountOverview, getCreatorStanding } from "../models/stats.model";
import {
  quizImageGenerator,
  updateQuizThumbnails,
} from "../utils/imageGeneration";

const MY_SORTS = ["newest", "popular", "rated"] as const;

// load a quiz and make sure the current user owns it
async function requireOwnedQuiz(quizId: string | undefined, userId: string) {
  if (!quizId) throw new ApiError("Quiz id is not given", 400);
  const quiz = await prisma.quiz.findUnique({
    where: { id: quizId },
    select: { id: true, userId: true, title: true },
  });
  if (!quiz) throw new ApiError("Quiz not found", 404);
  if (quiz.userId !== userId) {
    throw new ApiError("You can only change your own quizzes", 403);
  }
  return quiz;
}

// GET /quiz/mine?difficulty&sort=newest|popular|rated&page&limit
export async function getMyQuizzes(req: Request, res: Response) {
  const query = parseListQuery(req.query, { sorts: MY_SORTS });
  const { quizzes, total } = await findLibraryQuizzes({
    userId: req.user,
    ownerId: req.user,
    difficulty: query.difficulty,
    sort: query.sort,
    q: query.q,
    skip: query.skip,
    limit: query.limit,
  });
  return res.json(paginated(quizzes, total, query, "Fetched your quizzes"));
}

// GET /quiz/mine/latest -> the most recently created quiz (or null)
export async function getMyLatestQuiz(req: Request, res: Response) {
  const latest = await prisma.quiz.findFirst({
    where: { userId: req.user },
    orderBy: { createdAt: "desc" },
    select: quizCardSelect,
  });
  const [card] = latest ? await decorateQuizCards([latest], req.user) : [];
  return res.json({ data: card ?? null, message: "Fetched latest quiz" });
}

// GET /user/overview -> Account Overview card
export async function getOverview(req: Request, res: Response) {
  const overview = await getAccountOverview(req.user);
  return res.json({ data: overview, message: "Fetched account overview" });
}

// PUT /quiz/:quizId -> edit title/description/difficulty/questions
export async function updateQuiz(req: Request, res: Response) {
  const quiz = await requireOwnedQuiz(req.params.quizId, req.user);

  const parsed = quizFormValidation.safeParse(req.body);
  if (!parsed.success) {
    throw new ApiError(
      parsed.error.issues[0]?.message ?? "Quiz Form Validation Failed",
      400,
    );
  }
  const data = parsed.data;
  if (data.quiz.length === 0) {
    throw new ApiError("A quiz needs at least one question", 400);
  }

  // replace questions atomically (old hosted sessions keep their own point snapshots)
  await prisma.$transaction([
    prisma.question.deleteMany({ where: { quizId: quiz.id } }),
    prisma.quiz.update({
      where: { id: quiz.id },
      data: {
        title: data.title,
        description: data.description,
        difficulty: data.difficulty,
        questions: {
          create: data.quiz.map((q) => ({
            question: q.question,
            points: q.points,
            options: {
              create: q.options.map((opt) => ({
                text: opt.text,
                isCorrect: opt.isCorrect,
              })),
            },
          })),
        },
      },
    }),
  ]);

  // new title -> new thumbnail (in the background, the edit is already saved)
  if (data.title.trim() !== quiz.title.trim()) {
    quizImageGenerator({ title: data.title })
      .then((url) => updateQuizThumbnails(quiz.id, url))
      .catch((err) => console.error("thumbnail regeneration failed:", err));
  }

  return res.json({
    message: "Your quiz has been updated",
    quizId: quiz.id,
  });
}

// DELETE /quiz/:quizId -> delete quiz (and its hosted sessions, via cascade)
export async function deleteQuiz(req: Request, res: Response) {
  const quiz = await requireOwnedQuiz(req.params.quizId, req.user);
  await prisma.quiz.delete({ where: { id: quiz.id } });
  return res.json({ message: "Quiz deleted", quizId: quiz.id });
}

/* ------------------------- public profile (no auth) ------------------------- */

async function requirePublicUser(userId: string | undefined) {
  if (!userId) throw new ApiError("User id is not given", 400);
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, username: true, role: true, createdAt: true },
  });
  if (!user || user.role !== "user") throw new ApiError("Profile not found", 404);
  return user;
}

// GET /public/users/:userId
export async function getPublicProfile(req: Request, res: Response) {
  const user = await requirePublicUser(req.params.userId);
  const [standing, sessionsHosted] = await Promise.all([
    getCreatorStanding(user.id),
    prisma.hostedQuizzes.count({ where: { hostId: user.id } }),
  ]);
  return res.json({
    data: {
      id: user.id,
      username: user.username,
      joinedAt: user.createdAt,
      totalQuizzes: standing?.quizzesCreated ?? 0,
      sessionsHosted,
      globalRank: standing?.rank ?? null,
      totalUsers: standing?.totalUsers ?? 0,
    },
    message: "Fetched profile",
  });
}

// GET /public/users/:userId/quizzes?difficulty&sort&page&limit
export async function getPublicProfileQuizzes(req: Request, res: Response) {
  const user = await requirePublicUser(req.params.userId);
  const query = parseListQuery(req.query, { sorts: LIBRARY_SORTS });
  const { quizzes, total } = await findLibraryQuizzes({
    userId: null, // anonymous viewer
    ownerId: user.id,
    difficulty: query.difficulty,
    sort: query.sort,
    q: query.q,
    skip: query.skip,
    limit: query.limit,
  });
  return res.json(paginated(quizzes, total, query, "Fetched profile quizzes"));
}
