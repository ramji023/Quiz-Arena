import { Request, Response } from "express"; // import type of Request and Response from express
import { z } from "zod";
import { paginated, parseListQuery } from "../utils/pagination";
import {
  getLeagueLeaderboard,
  getLeagueOverview,
  leagueForScore,
  LEAGUES,
  type LeagueId,
} from "../models/league.model";
import { getCreatorStanding } from "../models/stats.model";

// GET /league -> my league card + tiers
export async function getLeagues(req: Request, res: Response) {
  const data = await getLeagueOverview(req.user);
  return res.json({ data, message: "Fetched leagues" });
}

const leagueParam = z.enum(
  LEAGUES.map((l) => l.id) as [LeagueId, ...LeagueId[]],
);

// GET /league/leaderboard?league=gold&page&limit (default: my league)
export async function getLeaderboard(req: Request, res: Response) {
  const query = parseListQuery(req.query, { sorts: ["rank"], defaultLimit: 10 });
  let league = leagueParam.safeParse(req.query.league).data;
  if (!league) {
    const me = await getCreatorStanding(req.user);
    league = leagueForScore(me?.score ?? 0);
  }
  const { rows, total } = await getLeagueLeaderboard(
    req.user,
    league,
    query.skip,
    query.limit,
  );
  return res.json({
    ...paginated(rows, total, query, "Fetched league leaderboard"),
    league,
  });
}
