import { Request, Response } from "express"; // import type of Request and Response from express
import { paginated, parseDateRange, parseListQuery } from "../utils/pagination";
import { findHostedSessions, getHostingMetrics } from "../models/history.model";

// GET /quiz/hosted?range=all|7d|30d|90d|custom&from&to&page&limit
export async function getHostedSessions(req: Request, res: Response) {
  const query = parseListQuery(req.query, {
    sorts: ["newest"],
    defaultLimit: 10,
  });
  const range = parseDateRange(req.query);
  const { sessions, total } = await findHostedSessions({
    hostId: req.user,
    range,
    skip: query.skip,
    limit: query.limit,
  });
  return res.json(paginated(sessions, total, query, "Fetched hosted sessions"));
}

// GET /quiz/hosted/metrics?range&from&to
export async function getHostedMetrics(req: Request, res: Response) {
  const range = parseDateRange(req.query);
  const metrics = await getHostingMetrics(req.user, range);
  return res.json({ data: metrics, message: "Fetched hosting metrics" });
}
