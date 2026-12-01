import { prisma, Prisma } from "@repo/database"; // import prisma client instance from @repo/database package
import type { DifficultyFilter } from "../utils/pagination";

export const LIBRARY_SORTS = ["popular", "newest", "rated"] as const;
export type LibrarySort = (typeof LIBRARY_SORTS)[number];

// card fields shared by every quiz list (library, saved, your quizzes)
export const quizCardSelect = {
  id: true,
  title: true,
  description: true,
  thumbnails: true,
  difficulty: true,
  createdAt: true,
  updatedAt: true,
  ratingAvg: true,
  ratingCount: true,
  _count: { select: { questions: true } },
} satisfies Prisma.QuizSelect;

type QuizCardRow = Prisma.QuizGetPayload<{ select: typeof quizCardSelect }>;

export type QuizCardData = QuizCardRow & {
  playersCount: number;
  isSaved: boolean;
};

// total players across every hosted session, per quiz
async function playersCountByQuiz(quizIds: string[]) {
  if (quizIds.length === 0) return new Map<string, number>();
  const rows = await prisma.$queryRaw<{ quizId: string; players: bigint }[]>`
    SELECT h."quizId", COUNT(p.id) AS players
    FROM "HostedQuizzes" h
    JOIN "QuizPlayer" p ON p.host_quiz_id = h.id
    WHERE h."quizId" IN (${Prisma.join(quizIds)})
    GROUP BY h."quizId"`;
  return new Map(rows.map((r) => [r.quizId, Number(r.players)]));
}

// which of these quizzes the user has bookmarked
async function savedSetForUser(userId: string | null, quizIds: string[]) {
  if (!userId || quizIds.length === 0) return new Set<string>();
  const saved = await prisma.savedQuiz.findMany({
    where: { userId, quizId: { in: quizIds } },
    select: { quizId: true },
  });
  return new Set(saved.map((s) => s.quizId));
}

// add playersCount + isSaved to card rows, keeping their order
// (userId null = anonymous viewer, isSaved is always false)
export async function decorateQuizCards(
  rows: QuizCardRow[],
  userId: string | null,
): Promise<QuizCardData[]> {
  const ids = rows.map((r) => r.id);
  const [players, saved] = await Promise.all([
    playersCountByQuiz(ids),
    savedSetForUser(userId, ids),
  ]);
  return rows.map((row) => ({
    ...row,
    playersCount: players.get(row.id) ?? 0,
    isSaved: saved.has(row.id),
  }));
}

/*
 * paginated quiz cards
 * - default: public library = user-created quizzes only
 *   (arena quizzes are shown in arenas, system-owned quizzes are excluded)
 * - ownerId: only that user's quizzes (Your Quizzes / public profile)
 */
export async function findLibraryQuizzes({
  userId,
  ownerId,
  difficulty,
  sort,
  q,
  skip,
  limit,
}: {
  userId: string | null; // viewer (for isSaved), null when anonymous
  ownerId?: string;
  difficulty: DifficultyFilter;
  sort: LibrarySort;
  q: string;
  skip: number;
  limit: number;
}) {
  const conditions: Prisma.Sql[] = [
    Prisma.sql`q."arenaId" IS NULL`,
    Prisma.sql`u.role = 'user'`,
  ];
  if (ownerId) conditions.push(Prisma.sql`q."userId" = ${ownerId}`);
  if (difficulty !== "all") {
    conditions.push(Prisma.sql`q.difficulty = ${difficulty}::"Difficulty"`);
  }
  if (q) {
    const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    conditions.push(
      Prisma.sql`(q.title ILIKE ${like} OR q.description ILIKE ${like})`,
    );
  }
  const where = Prisma.join(conditions, " AND ");

  const orderBy = {
    popular: Prisma.sql`COUNT(p.id) DESC, q."createdAt" DESC`,
    newest: Prisma.sql`q."createdAt" DESC`,
    rated: Prisma.sql`q."ratingAvg" DESC, q."ratingCount" DESC, q."createdAt" DESC`,
  }[sort];

  // one query for the ordered page of ids + one for the total
  const [idRows, totalRows] = await Promise.all([
    prisma.$queryRaw<{ id: string }[]>`
      SELECT q.id
      FROM "Quiz" q
      JOIN "User" u ON u.id = q."userId"
      LEFT JOIN "HostedQuizzes" h ON h."quizId" = q.id
      LEFT JOIN "QuizPlayer" p ON p.host_quiz_id = h.id
      WHERE ${where}
      GROUP BY q.id
      ORDER BY ${orderBy}, q.id
      LIMIT ${limit} OFFSET ${skip}`,
    prisma.$queryRaw<{ total: bigint }[]>`
      SELECT COUNT(*) AS total
      FROM "Quiz" q
      JOIN "User" u ON u.id = q."userId"
      WHERE ${where}`,
  ]);

  const ids = idRows.map((r) => r.id);
  const rows = await prisma.quiz.findMany({
    where: { id: { in: ids } },
    select: quizCardSelect,
  });
  // restore the SQL order
  const byId = new Map(rows.map((r) => [r.id, r]));
  const ordered = ids.map((id) => byId.get(id)).filter((r) => !!r);

  return {
    quizzes: await decorateQuizCards(ordered, userId),
    total: Number(totalRows[0]?.total ?? 0),
  };
}

// bookmark a quiz (idempotent)
export async function saveQuizForUser(userId: string, quizId: string) {
  await prisma.savedQuiz.upsert({
    where: { userId_quizId: { userId, quizId } },
    update: {},
    create: { userId, quizId },
  });
}

// remove a bookmark (idempotent)
export async function unsaveQuizForUser(userId: string, quizId: string) {
  await prisma.savedQuiz.deleteMany({ where: { userId, quizId } });
}

// create/update the user's rating and refresh the quiz's denormalized average
export async function rateQuiz(userId: string, quizId: string, value: number) {
  return prisma.$transaction(async (tx) => {
    await tx.quizRating.upsert({
      where: { quizId_userId: { quizId, userId } },
      update: { value },
      create: { quizId, userId, value },
    });
    const agg = await tx.quizRating.aggregate({
      where: { quizId },
      _avg: { value: true },
      _count: { _all: true },
    });
    const ratingAvg = Math.round((agg._avg.value ?? 0) * 10) / 10;
    const ratingCount = agg._count._all;
    // raw update so a rating doesn't bump the quiz's "updatedAt" (that means "edited")
    await tx.$executeRaw`
      UPDATE "Quiz" SET "ratingAvg" = ${ratingAvg}, "ratingCount" = ${ratingCount}
      WHERE id = ${quizId}`;
    return { ratingAvg, ratingCount, myRating: value };
  });
}

// the user's own rating + bookmark state for one quiz
export async function quizUserState(userId: string, quizId: string) {
  const [rating, saved] = await Promise.all([
    prisma.quizRating.findUnique({
      where: { quizId_userId: { quizId, userId } },
      select: { value: true },
    }),
    prisma.savedQuiz.findUnique({
      where: { userId_quizId: { userId, quizId } },
      select: { id: true },
    }),
  ]);
  return { myRating: rating?.value ?? null, isSaved: !!saved };
}
