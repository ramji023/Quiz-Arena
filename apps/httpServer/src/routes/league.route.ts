import express from "express";
import authMiddleware from "../middleware/auth.middleware";
import { getLeaderboard, getLeagues } from "../controllers/league.controller";

// creator leagues (derived from the creator score, see models/league.model.ts)
const router: express.Router = express.Router();

router.route("/").all(authMiddleware).get(getLeagues); // my league + all tiers

router.route("/leaderboard").all(authMiddleware).get(getLeaderboard); // members of one league

export default router;
