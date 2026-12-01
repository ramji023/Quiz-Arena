import express from "express";
// import authentication route
import authMiddleware from "../middleware/auth.middleware";
// import quiz-related operations controllers
import {
  createAiQuiz,
  createQuiz,
  getAllHostedQuizzes,
  getAllQuiz,
  getAllSavedQuiz,
  getAllYourQuiz,
  getSingleQuiz,
} from "../controllers/quiz.controller";
import {
  getLibrary,
  putRating,
  saveQuiz,
  unsaveQuiz,
} from "../controllers/library.controller";
import {
  deleteQuiz,
  getMyLatestQuiz,
  getMyQuizzes,
  updateQuiz,
} from "../controllers/myQuiz.controller";
import {
  getHostedMetrics,
  getHostedSessions,
} from "../controllers/history.controller";
import {
  getSessionResults,
  shareSession,
  unshareSession,
} from "../controllers/results.controller";
import { getQuickPlay } from "../controllers/arena.controller";
import { searchAll } from "../controllers/search.controller";

// initialize express.Router
const router: express.Router = express.Router();

router.route("/getAllQuiz").all(authMiddleware).get(getAllQuiz); // handles getting all the quizzes of application (protected)

router.route("/getQuiz/:quizId").all(authMiddleware).get(getSingleQuiz); // handles getting single quiz data (protected)

router.route("/getAllHostedQuizzes").all(authMiddleware).get(getAllHostedQuizzes); // get all the hosted quizzes data (host played those quizzes)

router.route("/getHostQuiz/:quizId").all(authMiddleware).get(getSessionResults); // handles getting single host quiz data (protected)

router.route("/getAllSavedQuizzes").all(authMiddleware).get(getAllSavedQuiz); // handle getting all the quizzes saved by user

router.route("/getAllYourQuizzes").all(authMiddleware).get(getAllYourQuiz); // handle getting all the quizzes made by user

router.route("/library").all(authMiddleware).get(getLibrary); // paginated + filtered quiz library (home page)

router
  .route("/:quizId/save")
  .all(authMiddleware)
  .post(saveQuiz) // bookmark a quiz
  .delete(unsaveQuiz); // remove bookmark

router.route("/:quizId/rating").all(authMiddleware).put(putRating); // rate a quiz 1..5

router.route("/hosted").all(authMiddleware).get(getHostedSessions); // paginated + date-filtered hosting history

router.route("/hosted/metrics").all(authMiddleware).get(getHostedMetrics); // history cards (sessions, players, accuracy, live)

router
  .route("/hosted/:quizId/share")
  .all(authMiddleware)
  .post(shareSession) // create/get public analytics link
  .delete(unshareSession); // turn the link off

router.route("/search").all(authMiddleware).get(searchAll); // navbar quick search (quizzes + arenas)

router.route("/quick-play").all(authMiddleware).get(getQuickPlay); // random playable quiz for "Start Quick Play"

router.route("/mine").all(authMiddleware).get(getMyQuizzes); // paginated + filtered quizzes created by user

router.route("/mine/latest").all(authMiddleware).get(getMyLatestQuiz); // user's newest quiz (Your Quizzes hero card)

router.route("/createQuiz").all(authMiddleware).post(createQuiz); // handles creating a new quiz (protected)

router.route("/createAiQuiz").all(authMiddleware).post(createAiQuiz); // handles creating  a new quiz using AI  (protected)

// keep these last: "/:quizId" would otherwise match the static paths above
router
  .route("/:quizId")
  .all(authMiddleware)
  .put(updateQuiz) // edit quiz (owner only)
  .delete(deleteQuiz); // delete quiz (owner only)

export default router;
