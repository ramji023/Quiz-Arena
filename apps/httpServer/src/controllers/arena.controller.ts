import { Request, Response } from "express"; // import type of Request and Response from express
import ApiError from "../utils/customError"; // import custom ApiError class
import { paginated, parseListQuery } from "../utils/pagination";
import {
  findAllArenas,
  findFeaturedArenas,
  pickQuickPlayQuiz,
} from "../models/arena.model";

// GET /arena/featured -> this week's 3 arenas
export async function getFeaturedArenas(req: Request, res: Response) {
  const arenas = await findFeaturedArenas();
  return res.json({ data: arenas, message: "Fetched featured arenas" });
}

// GET /arena?page&limit -> all arenas, newest week first
export async function getAllArenas(req: Request, res: Response) {
  const query = parseListQuery(req.query, {
    sorts: ["newest"],
    defaultLimit: 9,
  });
  const { arenas, total } = await findAllArenas(query.skip, query.limit);
  return res.json(paginated(arenas, total, query, "Fetched arenas"));
}

// GET /quiz/quick-play -> { quizId } of a random playable quiz
export async function getQuickPlay(req: Request, res: Response) {
  const quizId = await pickQuickPlayQuiz();
  if (!quizId) throw new ApiError("No quizzes available to play yet", 404);
  return res.json({ data: { quizId }, message: "Picked a quiz" });
}
