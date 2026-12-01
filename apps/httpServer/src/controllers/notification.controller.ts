import { Request, Response } from "express"; // import type of Request and Response from express
import { z } from "zod";
import { prisma } from "@repo/database";
import ApiError from "../utils/customError"; // import custom ApiError class

const listQuery = z.object({
  limit: z.coerce.number().int().min(1).max(30).catch(10),
  cursor: z.string().uuid().optional().catch(undefined), // id of the last item seen
});

// GET /notifications?limit&cursor -> newest first, cursor pagination ("Load more")
export async function getNotifications(req: Request, res: Response) {
  const { limit, cursor } = listQuery.parse(req.query);
  const items = await prisma.notification.findMany({
    where: { userId: req.user },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1, // one extra to know if there is more
    ...(cursor && { cursor: { id: cursor }, skip: 1 }),
    select: {
      id: true,
      type: true,
      title: true,
      body: true,
      link: true,
      read: true,
      createdAt: true,
    },
  });
  const hasMore = items.length > limit;
  const data = hasMore ? items.slice(0, limit) : items;
  return res.json({
    data,
    nextCursor: hasMore ? data[data.length - 1]!.id : null,
    message: "Fetched notifications",
  });
}

// GET /notifications/unread-count -> drives the dot on the bell
export async function getUnreadCount(req: Request, res: Response) {
  const count = await prisma.notification.count({
    where: { userId: req.user, read: false },
  });
  return res.json({ data: { count }, message: "Fetched unread count" });
}

// PATCH /notifications/:id/read
export async function markRead(req: Request, res: Response) {
  const id = req.params.id;
  if (!id) throw new ApiError("Notification id is not given", 400);
  // scoped to the user: someone else's id simply matches nothing
  const result = await prisma.notification.updateMany({
    where: { id, userId: req.user },
    data: { read: true },
  });
  if (result.count === 0) throw new ApiError("Notification not found", 404);
  return res.json({ message: "Marked as read" });
}

// PATCH /notifications/read-all
export async function markAllRead(req: Request, res: Response) {
  const result = await prisma.notification.updateMany({
    where: { userId: req.user, read: false },
    data: { read: true },
  });
  return res.json({ data: { updated: result.count }, message: "All read" });
}
