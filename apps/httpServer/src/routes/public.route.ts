import express from "express";
import {
  getPublicProfile,
  getPublicProfileQuizzes,
} from "../controllers/myQuiz.controller";
import { getPublicResults } from "../controllers/results.controller";

// routes that anyone can read without logging in
const router: express.Router = express.Router();

router.route("/users/:userId").get(getPublicProfile); // public profile header (name, stats, rank)

router.route("/users/:userId/quizzes").get(getPublicProfileQuizzes); // public profile quiz library

router.route("/results/:shareToken").get(getPublicResults); // shared session analytics (read-only)

export default router;
