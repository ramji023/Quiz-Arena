import { Request, Response } from "express"; // import type of Request and Response from express
import { z } from "zod";
import { prisma, Prisma } from "@repo/database";

const searchQuery = z.object({
  q: z.string().trim().max(100).catch(""),
  limit: z.coerce.number().int().min(1).max(10).catch(5),
});

const DIFFICULTY_ORDER = { easy: 0, medium: 1, hard: 2 } as const;

/*
 * GET /quiz/search?q=&limit=5 -> navbar quick search
 * quizzes: user-created quizzes (title starts-with ranks first)
 * arenas: weekly arenas with their quiz ids per difficulty
 */
export async function searchAll(req: Request, res: Response) {
  const { q, limit } = searchQuery.parse(req.query);
  if (q.length < 2) {
    return res.json({ data: { quizzes: [], arenas: [] }, message: "Too short" });
  }
  const escaped = q.replace(/[\\%_]/g, (c) => `\\${c}`);
  const like = `%${escaped}%`;
  const prefix = `${escaped}%`;

  const [quizzes, arenas] = await Promise.all([
    prisma.$queryRaw<
      {
        id: string;
        title: string;
        difficulty: "easy" | "medium" | "hard";
        thumbnails: string | null;
        questions: bigint;
      }[]
    >`
      SELECT q.id, q.title, q.difficulty, q.thumbnails,
             (SELECT COUNT(*) FROM "Question" x WHERE x."quizId" = q.id) AS questions
      FROM "Quiz" q
      JOIN "User" u ON u.id = q."userId"
      WHERE q."arenaId" IS NULL AND u.role = 'user'
        AND (q.title ILIKE ${like} OR q.description ILIKE ${like})
      ORDER BY (q.title ILIKE ${prefix}) DESC, (q.title ILIKE ${like}) DESC, q."createdAt" DESC
      LIMIT ${limit}`,
    prisma.arena.findMany({
      where: {
        quizzes: { some: {} },
        OR: [
          { title: { contains: q, mode: "insensitive" } },
          { description: { contains: q, mode: "insensitive" } },
        ],
      } satisfies Prisma.ArenaWhereInput,
      orderBy: { weekKey: "desc" },
      take: limit,
      select: {
        id: true,
        title: true,
        thumbnail: true,
        weekKey: true,
        quizzes: { select: { id: true, difficulty: true } },
      },
    }),
  ]);

  return res.json({
    data: {
      quizzes: quizzes.map((x) => ({ ...x, questions: Number(x.questions) })),
      arenas: arenas.map((a) => ({
        ...a,
        quizzes: [...a.quizzes].sort(
          (x, y) =>
            DIFFICULTY_ORDER[x.difficulty] - DIFFICULTY_ORDER[y.difficulty],
        ),
      })),
    },
    message: "Search results",
  });
}
