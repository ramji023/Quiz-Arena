import { prisma, Prisma } from "@repo/database"; // import prisma client instance from @repo/database package
import { getWeekKey } from "../utils/arenaGenerator";

const DIFFICULTY_ORDER = { easy: 0, medium: 1, hard: 2 } as const;

const arenaSelect = {
  id: true,
  title: true,
  description: true,
  thumbnail: true,
  weekKey: true,
  slot: true,
  createdAt: true,
  quizzes: {
    select: {
      id: true,
      difficulty: true,
      _count: { select: { questions: true } },
    },
  },
} satisfies Prisma.ArenaSelect;

type ArenaRow = Prisma.ArenaGetPayload<{ select: typeof arenaSelect }>;

// players across every session of the given quizzes
async function playersByQuiz(quizIds: string[]) {
  if (quizIds.length === 0) return new Map<string, number>();
  const rows = await prisma.$queryRaw<{ quizId: string; players: bigint }[]>`
    SELECT h."quizId", COUNT(p.id) AS players
    FROM "HostedQuizzes" h
    JOIN "QuizPlayer" p ON p.host_quiz_id = h.id
    WHERE h."quizId" IN (${Prisma.join(quizIds)})
    GROUP BY h."quizId"`;
  return new Map(rows.map((r) => [r.quizId, Number(r.players)]));
}

// shape for the client: quizzes sorted easy -> hard, play counts, current-week flag
async function present(arenas: ArenaRow[]) {
  const currentWeek = getWeekKey();
  const players = await playersByQuiz(
    arenas.flatMap((a) => a.quizzes.map((q) => q.id)),
  );
  return arenas.map((a) => {
    const quizzes = [...a.quizzes]
      .filter((q) => q._count.questions > 0)
      .sort(
        (x, y) => DIFFICULTY_ORDER[x.difficulty] - DIFFICULTY_ORDER[y.difficulty],
      )
      .map((q) => ({
        id: q.id,
        difficulty: q.difficulty,
        questions: q._count.questions,
        players: players.get(q.id) ?? 0,
      }));
    return {
      id: a.id,
      title: a.title,
      description: a.description,
      thumbnail: a.thumbnail,
      weekKey: a.weekKey,
      isCurrent: a.weekKey === currentWeek,
      totalPlayers: quizzes.reduce((sum, q) => sum + q.players, 0),
      quizzes,
    };
  });
}

/*
 * this week's arenas; until they exist (job still running / failed),
 * fall back to the latest week that has arenas with playable quizzes
 */
export async function findFeaturedArenas() {
  const latest = await prisma.arena.findFirst({
    where: { quizzes: { some: { questions: { some: {} } } } },
    orderBy: [{ weekKey: "desc" }],
    select: { weekKey: true },
  });
  if (!latest) return [];
  const currentWeek = getWeekKey();
  const current = await prisma.arena.count({
    where: { weekKey: currentWeek, quizzes: { some: {} } },
  });
  const weekKey = current > 0 ? currentWeek : latest.weekKey;
  const arenas = await prisma.arena.findMany({
    where: { weekKey, quizzes: { some: {} } },
    orderBy: { slot: "asc" },
    select: arenaSelect,
  });
  return present(arenas);
}

// every arena ever generated, newest week first
export async function findAllArenas(skip: number, limit: number) {
  const where = { quizzes: { some: {} } } satisfies Prisma.ArenaWhereInput;
  const [arenas, total] = await Promise.all([
    prisma.arena.findMany({
      where,
      orderBy: [{ weekKey: "desc" }, { slot: "asc" }],
      skip,
      take: limit,
      select: arenaSelect,
    }),
    prisma.arena.count({ where }),
  ]);
  return { arenas: await present(arenas), total };
}

/*
 * Quick Play: a random playable quiz,
 * preferring this week's featured arenas, else the whole library
 */
export async function pickQuickPlayQuiz() {
  const featured = await findFeaturedArenas();
  const featuredIds = featured.flatMap((a) => a.quizzes.map((q) => q.id));
  if (featuredIds.length > 0) {
    return featuredIds[Math.floor(Math.random() * featuredIds.length)]!;
  }
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT q.id
    FROM "Quiz" q
    JOIN "User" u ON u.id = q."userId"
    WHERE u.role = 'user'
      AND EXISTS (SELECT 1 FROM "Question" qq WHERE qq."quizId" = q.id)
    ORDER BY random()
    LIMIT 1`;
  return rows[0]?.id ?? null;
}
