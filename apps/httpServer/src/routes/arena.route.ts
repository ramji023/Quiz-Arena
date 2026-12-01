import express from "express";
import authMiddleware from "../middleware/auth.middleware";
import {
  getAllArenas,
  getFeaturedArenas,
} from "../controllers/arena.controller";

// weekly Featured Arenas (generated automatically, see utils/arenaGenerator.ts)
const router: express.Router = express.Router();

router.route("/featured").all(authMiddleware).get(getFeaturedArenas); // this week's arenas

router.route("/").all(authMiddleware).get(getAllArenas); // all arenas, paginated

export default router;
