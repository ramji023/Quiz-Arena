import { Request, Response } from "express"; // import type of Request and Response from express
import ApiError from "../utils/customError"; // import custom ApiError class
import { parseListQuery } from "../utils/pagination";
import {
  ensureShareToken,
  findSessionResults,
  findSharedResults,
  revokeShareToken,
} from "../models/results.model";

const LEADERBOARD_PAGE_SIZE = 10;

function paging(query: unknown) {
  const { page, limit } = parseListQuery(query, {
    sorts: ["rank"],
    defaultLimit: LEADERBOARD_PAGE_SIZE,
  });
  return { page, limit };
}

// load a session's results and make sure the current user hosted it
async function requireOwnSession(req: Request) {
  const hostQuizId = req.params.quizId;
  if (!hostQuizId) throw new ApiError("Host Quiz id is not provided", 400);
  const found = await findSessionResults(hostQuizId, paging(req.query));
  if (!found) throw new ApiError("Host Quiz Id is invalid", 404);
  if (found.hostId !== req.user) {
    throw new ApiError("You can only view results of sessions you hosted", 403);
  }
  return found;
}

// GET /quiz/getHostQuiz/:quizId?page&limit -> results + paginated leaderboard
export async function getSessionResults(req: Request, res: Response) {
  const { results, shareToken } = await requireOwnSession(req);
  return res.json({
    data: { ...results, shareToken },
    message: "Host Quiz data has been successfully fetched.",
  });
}

// POST /quiz/hosted/:quizId/share -> public share token (created once)
export async function shareSession(req: Request, res: Response) {
  const { results } = await requireOwnSession(req);
  const shareToken = await ensureShareToken(results.id);
  return res.json({ data: { shareToken }, message: "Share link ready" });
}

// DELETE /quiz/hosted/:quizId/share -> old link stops working
export async function unshareSession(req: Request, res: Response) {
  const { results } = await requireOwnSession(req);
  await revokeShareToken(results.id);
  return res.json({ data: { shareToken: null }, message: "Sharing stopped" });
}

// GET /public/results/:shareToken?page&limit (no login)
export async function getPublicResults(req: Request, res: Response) {
  const token = req.params.shareToken;
  if (!token) throw new ApiError("Share link is invalid", 400);
  const results = await findSharedResults(token, paging(req.query));
  if (!results) throw new ApiError("This share link is invalid or was turned off", 404);
  return res.json({ data: results, message: "Fetched shared results" });
}
