import { Request, Response } from "express"; // import type of Request and Response from express
import { z } from "zod";
import { prisma } from "@repo/database";
import ApiError from "../utils/customError"; // import custom ApiError class
import { paginated, parseListQuery } from "../utils/pagination";
import {
  findLibraryQuizzes,
  LIBRARY_SORTS,
  rateQuiz,
  saveQuizForUser,
  unsaveQuizForUser,
} from "../models/library.model";

// make sure the quiz exists and return its owner id
async function requireQuiz(quizId: string | undefined) {
  if (!quizId) throw new ApiError("Quiz id is not given", 400);
  const quiz = await prisma.quiz.findUnique({
    where: { id: quizId },
    select: { id: true, userId: true },
  });
  if (!quiz) throw new ApiError("Quiz not found", 404);
  return quiz;
}

// GET /quiz/library?difficulty&sort=popular|newest|rated&page&limit&q
export async function getLibrary(req: Request, res: Response) {
  const userId = req.user;
  const query = parseListQuery(req.query, { sorts: LIBRARY_SORTS });

  const { quizzes, total } = await findLibraryQuizzes({
    userId,
    difficulty: query.difficulty,
    sort: query.sort,
    q: query.q,
    skip: query.skip,
    limit: query.limit,
  });

  return res.json(paginated(quizzes, total, query, "Fetched quiz library"));
}

// POST /quiz/:quizId/save
export async function saveQuiz(req: Request, res: Response) {
  const quiz = await requireQuiz(req.params.quizId);
  await saveQuizForUser(req.user, quiz.id);
  return res.json({ data: { isSaved: true }, message: "Quiz saved" });
}

// DELETE /quiz/:quizId/save
export async function unsaveQuiz(req: Request, res: Response) {
  const quiz = await requireQuiz(req.params.quizId);
  await unsaveQuizForUser(req.user, quiz.id);
  return res.json({ data: { isSaved: false }, message: "Quiz removed from saved" });
}

const ratingValidation = z.object({
  value: z.number().int().min(1, "Rating must be 1-5").max(5, "Rating must be 1-5"),
});

// PUT /quiz/:quizId/rating  { value: 1..5 }
export async function putRating(req: Request, res: Response) {
  const quiz = await requireQuiz(req.params.quizId);
  if (quiz.userId === req.user) {
    throw new ApiError("You can't rate your own quiz", 403);
  }
  const parsed = ratingValidation.safeParse(req.body);
  if (!parsed.success) {
    throw new ApiError(parsed.error.issues[0]?.message ?? "Invalid rating", 400);
  }
  const result = await rateQuiz(req.user, quiz.id, parsed.data.value);
  return res.json({ data: result, message: "Thanks for rating!" });
}
