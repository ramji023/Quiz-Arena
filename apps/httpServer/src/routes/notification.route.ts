import express from "express";
import authMiddleware from "../middleware/auth.middleware";
import {
  getNotifications,
  getUnreadCount,
  markAllRead,
  markRead,
} from "../controllers/notification.controller";

// the bell in the navbar
const router: express.Router = express.Router();

router.route("/").all(authMiddleware).get(getNotifications); // newest first, cursor paginated

router.route("/unread-count").all(authMiddleware).get(getUnreadCount); // red dot

router.route("/read-all").all(authMiddleware).patch(markAllRead); // mark everything read

router.route("/:id/read").all(authMiddleware).patch(markRead); // mark one read

export default router;
