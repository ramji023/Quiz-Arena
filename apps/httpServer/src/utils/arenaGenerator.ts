import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { prisma } from "@repo/database"; // import prisma client instance from @repo/database package
import { quizImageGenerator } from "./imageGeneration";
import quizGenerator from "./quizGenerator";
import { cleanJson } from "./helperFun";
import { getSystemUserId } from "./systemUser";
import {
  quizFormValidation,
  type QuizFormState,
} from "../validations/quizForm.validation";

/*
 * Weekly Featured Arenas
 * ----------------------
 * Every week: 3 themed arenas, each with an easy (10 q), medium (8 q) and
 * hard (5 q) quiz, owned by the "QuizArena" system user.
 *
 * The job is idempotent and resumable: it only creates what is missing for the
 * current week, so it is safe to run on boot, on the weekly schedule and on the
 * nightly retry. A half-finished week (e.g. Gemini failed for one quiz) is
 * completed by the next run.
 */

export const ARENAS_PER_WEEK = 3;
export const QUIZ_FORMATS = [
  { difficulty: "easy", questions: 10 },
  { difficulty: "medium", questions: 8 },
  { difficulty: "hard", questions: 5 },
] as const;
type Difficulty = (typeof QUIZ_FORMATS)[number]["difficulty"];

const RETRIES = 2; // extra attempts per AI call
const HISTORY_WEEKS = 8; // themes from these weeks are not repeated

/*
 * week key in the server's local calendar, ISO-8601 style ("2026-W49"),
 * weeks start on Monday — same clock the cron schedule uses
 */
export function getWeekKey(date: Date = new Date()) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay() || 7; // Sunday -> 7
  d.setDate(d.getDate() + 4 - day); // move to the week's Thursday
  const yearStart = new Date(d.getFullYear(), 0, 1);
  const week = Math.ceil(
    ((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7,
  );
  return `${d.getFullYear()}-W${String(week).padStart(2, "0")}`;
}

/* ------------------------------ AI + images ------------------------------ */

const themesSchema = z
  .array(
    z.object({
      title: z.string().trim().min(3).max(80),
      description: z.string().trim().min(10).max(400),
    }),
  )
  .min(1);

export type ArenaTheme = z.infer<typeof themesSchema>[number];

// external calls, swappable in tests
export interface ArenaDeps {
  generateThemes: (count: number, avoid: string[]) => Promise<ArenaTheme[]>;
  generateQuiz: (
    topic: string,
    difficulty: Difficulty,
    questions: number,
  ) => Promise<QuizFormState>;
  generateImage: (title: string) => Promise<string>;
}

let ai: GoogleGenAI | null = null;
const gemini = () =>
  (ai ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY }));

async function geminiThemes(count: number, avoid: string[]) {
  const prompt = `You are a quiz arena generator. Generate ${count} unique and creative quiz arenas for this week.

Return ONLY a valid JSON array with exactly ${count} objects. No explanation, no markdown.
Each object: { "title": "Arena Title", "description": "A short, engaging description (2-3 sentences) that tells players what kind of questions to expect." }

Rules:
- Themes must be diverse (e.g. Science, History, Pop Culture, Nature, Technology, Sports, Geography, Movies, Food, Art, Music, Space).
- No two arenas in this batch may share a similar theme.
- Titles must be catchy and fun, under 60 characters.
${
  avoid.length
    ? `- Do NOT reuse or closely resemble any of these recent arenas:\n${avoid
        .map((t) => `  - ${t}`)
        .join("\n")}`
    : ""
}`;
  const response = await gemini().models.generateContent({
    model: "gemini-2.5-flash",
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    config: { temperature: 0.9 }, // variety week to week
  });
  return themesSchema.parse(JSON.parse(cleanJson(response.text ?? "")));
}

async function geminiQuiz(
  topic: string,
  difficulty: Difficulty,
  questions: number,
): Promise<QuizFormState> {
  const text = await quizGenerator({
    topic,
    difficulty,
    note: "Every question must have exactly 4 options and exactly one correct option.",
    questions: String(questions),
  });
  const parsed = quizFormValidation.parse({
    ...JSON.parse(cleanJson(text ?? "")),
    difficulty, // trust our format, not the model
  });
  return parsed;
}

export const defaultDeps: ArenaDeps = {
  generateThemes: geminiThemes,
  generateQuiz: geminiQuiz,
  generateImage: (title) => quizImageGenerator({ title }),
};

async function withRetries<T>(label: string, fn: () => Promise<T>) {
  let lastError: unknown;
  for (let attempt = 0; attempt <= RETRIES; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      console.warn(`[arenas] ${label} failed (attempt ${attempt + 1})`, err);
    }
  }
  throw lastError;
}

// a usable quiz: questions present, each with >= 2 options and exactly 1 correct
function isPlayable(quiz: QuizFormState) {
  return (
    quiz.quiz.length > 0 &&
    quiz.quiz.every(
      (q) =>
        q.options.length >= 2 &&
        q.options.filter((o) => o.isCorrect).length === 1,
    )
  );
}

/* --------------------------------- job ---------------------------------- */

let running: Promise<ArenaJobResult> | null = null;

export interface ArenaJobResult {
  weekKey: string;
  createdArenas: number;
  createdQuizzes: number;
  failedQuizzes: number;
  complete: boolean;
}

// run the weekly job (concurrent calls share the same run)
export function runWeeklyArenaJob(
  options: { now?: Date; deps?: ArenaDeps } = {},
) {
  running ??= generateWeek(options).finally(() => {
    running = null;
  });
  return running;
}

async function generateWeek({
  now = new Date(),
  deps = defaultDeps,
}: {
  now?: Date;
  deps?: ArenaDeps;
}): Promise<ArenaJobResult> {
  const weekKey = getWeekKey(now);
  const systemUserId = await getSystemUserId();
  let createdArenas = 0;
  let createdQuizzes = 0;
  let failedQuizzes = 0;

  const wasComplete = await isWeekComplete(weekKey);
  if (wasComplete) {
    return { weekKey, createdArenas, createdQuizzes, failedQuizzes, complete: true };
  }

  // 1) arenas for the free slots
  const existing = await prisma.arena.findMany({
    where: { weekKey },
    select: { slot: true, title: true },
  });
  const freeSlots = Array.from({ length: ARENAS_PER_WEEK }, (_, i) => i).filter(
    (slot) => !existing.some((a) => a.slot === slot),
  );

  if (freeSlots.length > 0) {
    const recent = await prisma.arena.findMany({
      orderBy: { createdAt: "desc" },
      take: ARENAS_PER_WEEK * HISTORY_WEEKS,
      select: { title: true },
    });
    const avoid = [...new Set(recent.map((a) => a.title))];
    const themes = await withRetries("themes", () =>
      deps.generateThemes(freeSlots.length, avoid),
    );
    // drop themes that repeat a recent title (case-insensitive)
    const seen = new Set(avoid.map((t) => t.toLowerCase()));
    const fresh = themes.filter((t) => {
      const key = t.title.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    for (const [i, slot] of freeSlots.entries()) {
      const theme = fresh[i];
      if (!theme) break; // fewer themes than slots: next run fills the rest
      const thumbnail = await deps
        .generateImage(theme.title)
        .catch((err) => {
          console.warn(`[arenas] thumbnail failed for "${theme.title}"`, err);
          return null; // the nightly thumbnail job can fill it later
        });
      // unique (weekKey, slot): a concurrent/duplicate run can't create twice
      await prisma.arena.upsert({
        where: { weekKey_slot: { weekKey, slot } },
        update: {},
        create: { ...theme, thumbnail, weekKey, slot },
      });
      createdArenas++;
    }
  }

  // 2) missing quizzes for every arena of the week
  const arenas = await prisma.arena.findMany({
    where: { weekKey },
    orderBy: { slot: "asc" },
    select: {
      id: true,
      title: true,
      description: true,
      thumbnail: true,
      quizzes: { select: { difficulty: true } },
    },
  });

  for (const arena of arenas) {
    for (const format of QUIZ_FORMATS) {
      if (arena.quizzes.some((q) => q.difficulty === format.difficulty)) continue;
      try {
        const quiz = await withRetries(
          `${arena.title} (${format.difficulty})`,
          async () => {
            const q = await deps.generateQuiz(
              `${arena.title}: ${arena.description}`,
              format.difficulty,
              format.questions,
            );
            if (!isPlayable(q)) throw new Error("generated quiz is not playable");
            return q;
          },
        );
        await prisma.quiz.create({
          data: {
            title: quiz.title,
            description: quiz.description,
            difficulty: format.difficulty,
            thumbnails: arena.thumbnail, // same artwork as its arena
            userId: systemUserId,
            arenaId: arena.id,
            questions: {
              create: quiz.quiz.map((q) => ({
                question: q.question,
                points: q.points || 10,
                options: { create: q.options },
              })),
            },
          },
        });
        createdQuizzes++;
      } catch (err) {
        failedQuizzes++;
        console.error(
          `[arenas] giving up on ${arena.title} (${format.difficulty}) for now`,
          err,
        );
      }
    }
  }

  const complete = await isWeekComplete(weekKey);
  // announce once: only the run that completes the week sends it
  if (complete && !wasComplete) await announceArenas(weekKey);

  console.log(
    `[arenas] ${weekKey}: +${createdArenas} arenas, +${createdQuizzes} quizzes, ${failedQuizzes} failed, complete=${complete}`,
  );
  return { weekKey, createdArenas, createdQuizzes, failedQuizzes, complete };
}

// 3 arenas, each with one quiz per difficulty
export async function isWeekComplete(weekKey: string) {
  const arenas = await prisma.arena.findMany({
    where: { weekKey },
    select: { quizzes: { select: { difficulty: true } } },
  });
  return (
    arenas.length >= ARENAS_PER_WEEK &&
    arenas.every((a) =>
      QUIZ_FORMATS.every((f) =>
        a.quizzes.some((q) => q.difficulty === f.difficulty),
      ),
    )
  );
}

// "new arenas are live" notification for every user
async function announceArenas(weekKey: string) {
  const [users, arenas] = await Promise.all([
    prisma.user.findMany({ where: { role: "user" }, select: { id: true } }),
    prisma.arena.findMany({
      where: { weekKey },
      orderBy: { slot: "asc" },
      select: { title: true },
    }),
  ]);
  if (users.length === 0) return;
  const names = arenas.map((a) => a.title).join(", ");
  await prisma.notification.createMany({
    data: users.map((u) => ({
      userId: u.id,
      type: "ARENA_DROP" as const,
      title: "New arenas are live!",
      body: `This week's arenas: ${names}.`,
      link: "/home/arenas",
    })),
  });
}
