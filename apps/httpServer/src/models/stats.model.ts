import { prisma, Prisma } from "@repo/database"; // import prisma client instance from @repo/database package

/*
 * Creator score (drives Global Rank, later Leagues):
 *   score = quizzes created x 10 + sessions hosted x 5
 * - arena (auto-generated) quizzes don't count
 * - only hosted sessions that had at least 1 player count,
 *   so hosting empty lobbies can't farm rank
 * - ties are broken by who joined first
 */
export const SCORE_PER_QUIZ_CREATED = 10;
export const SCORE_PER_SESSION_HOSTED = 5;

export interface CreatorStanding {
  quizzesCreated: number;
  sessionsHosted: number; // sessions with >= 1 player (counted for score)
  score: number;
  rank: number;
  totalUsers: number;
}

/*
 * every regular user with their creator score and global rank
 * (one definition shared by Global Rank, Leagues and the league leaderboard)
 */
const RANKED_CREATORS = Prisma.sql`
  WITH created AS (
    SELECT "userId" AS uid, COUNT(*) AS c
    FROM "Quiz"
    WHERE "arenaId" IS NULL
    GROUP BY "userId"
  ),
  hosted AS (
    SELECT h."hostId" AS uid, COUNT(*) AS c
    FROM "HostedQuizzes" h
    WHERE EXISTS (SELECT 1 FROM "QuizPlayer" p WHERE p.host_quiz_id = h.id)
    GROUP BY h."hostId"
  ),
  scored AS (
    SELECT
      u.id,
      u.username,
      u.league,
      u."createdAt",
      COALESCE(cr.c, 0) AS created,
      COALESCE(ho.c, 0) AS hosted,
      COALESCE(cr.c, 0) * ${SCORE_PER_QUIZ_CREATED} + COALESCE(ho.c, 0) * ${SCORE_PER_SESSION_HOSTED} AS score
    FROM "User" u
    LEFT JOIN created cr ON cr.uid = u.id
    LEFT JOIN hosted ho ON ho.uid = u.id
    WHERE u.role = 'user'
  ),
  ranked AS (
    SELECT
      *,
      RANK() OVER (ORDER BY score DESC, "createdAt" ASC, id ASC) AS rank,
      COUNT(*) OVER () AS total
    FROM scored
  )`;

type RankedRow = {
  id: string;
  username: string;
  league: string | null;
  created: bigint;
  hosted: bigint;
  score: bigint;
  rank: bigint;
  total: bigint;
};

export interface CreatorScore {
  id: string;
  username: string;
  storedLeague: string | null;
  quizzesCreated: number;
  sessionsHosted: number;
  score: number;
  rank: number;
  totalUsers: number;
}

const toScore = (r: RankedRow): CreatorScore => ({
  id: r.id,
  username: r.username,
  storedLeague: r.league,
  quizzesCreated: Number(r.created),
  sessionsHosted: Number(r.hosted),
  score: Number(r.score),
  rank: Number(r.rank),
  totalUsers: Number(r.total),
});

// all regular users, best first
export async function getAllCreatorScores(): Promise<CreatorScore[]> {
  const rows = await prisma.$queryRaw<RankedRow[]>`
    ${RANKED_CREATORS}
    SELECT id, username, league::text AS league, created, hosted, score, rank, total
    FROM ranked
    ORDER BY rank`;
  return rows.map(toScore);
}

// score + rank of one user among all regular users
export async function getCreatorStanding(
  userId: string,
): Promise<CreatorStanding | null> {
  const rows = await prisma.$queryRaw<RankedRow[]>`
    ${RANKED_CREATORS}
    SELECT id, username, league::text AS league, created, hosted, score, rank, total
    FROM ranked
    WHERE id = ${userId}`;
  const row = rows[0];
  if (!row) return null;
  const s = toScore(row);
  return {
    quizzesCreated: s.quizzesCreated,
    sessionsHosted: s.sessionsHosted,
    score: s.score,
    rank: s.rank,
    totalUsers: s.totalUsers,
  };
}

// everything the "Account Overview" card needs
export async function getAccountOverview(userId: string) {
  const [standing, totalHosted, uniquePlayers] = await Promise.all([
    getCreatorStanding(userId),
    prisma.hostedQuizzes.count({ where: { hostId: userId } }),
    /*
     * players join anonymously with a per-session id, so "unique" is
     * approximated by distinct (case-insensitive) player names
     */
    prisma.$queryRaw<{ n: bigint }[]>`
      SELECT COUNT(DISTINCT lower(trim(p."fullName"))) AS n
      FROM "QuizPlayer" p
      JOIN "HostedQuizzes" h ON h.id = p.host_quiz_id
      WHERE h."hostId" = ${userId}`,
  ]);

  return {
    totalQuizzes: standing?.quizzesCreated ?? 0,
    totalHosted,
    uniquePlayers: Number(uniquePlayers[0]?.n ?? 0),
    score: standing?.score ?? 0,
    globalRank: standing?.rank ?? null,
    totalUsers: standing?.totalUsers ?? 0,
  };
}
