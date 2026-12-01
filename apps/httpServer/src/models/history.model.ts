import { prisma, Prisma } from "@repo/database"; // import prisma client instance from @repo/database package

type Range = { gte?: Date; lte?: Date };

// SQL filter: sessions hosted by this user inside the date range
function sessionWhere(hostId: string, { gte, lte }: Range) {
  const parts: Prisma.Sql[] = [Prisma.sql`h."hostId" = ${hostId}`];
  if (gte) parts.push(Prisma.sql`h.start_date >= ${gte}`);
  if (lte) parts.push(Prisma.sql`h.start_date <= ${lte}`);
  return Prisma.join(parts, " AND ");
}

/*
 * points a session was worth: the snapshot taken when it was hosted,
 * falling back to the quiz's current questions for old sessions
 */
const SESSION_POINTS = Prisma.sql`COALESCE(
  h."totalPoints",
  (SELECT SUM(qq.points) FROM "Question" qq WHERE qq."quizId" = h."quizId")
)`;

export interface HistoryRow {
  id: string;
  start_date: Date;
  status: "live" | "ended";
  quiz: {
    id: string;
    title: string;
    thumbnails: string | null;
    difficulty: "easy" | "medium" | "hard";
    totalQuestions: number;
  };
  playersCount: number;
  avgAccuracy: number | null; // 0..100, null when nobody played
}

// one page of the user's hosted sessions, newest first
export async function findHostedSessions({
  hostId,
  range,
  skip,
  limit,
}: {
  hostId: string;
  range: Range;
  skip: number;
  limit: number;
}): Promise<{ sessions: HistoryRow[]; total: number }> {
  const where = sessionWhere(hostId, range);

  const [rows, totalRows] = await Promise.all([
    prisma.$queryRaw<
      {
        id: string;
        start_date: Date;
        status: "live" | "ended";
        quizId: string;
        title: string;
        thumbnails: string | null;
        difficulty: "easy" | "medium" | "hard";
        total_questions: number;
        players: bigint;
        avg_accuracy: number | null;
      }[]
    >`
      SELECT
        h.id,
        h.start_date,
        h.status,
        q.id AS "quizId",
        q.title,
        q.thumbnails,
        q.difficulty,
        COALESCE(
          h."totalQuestions",
          (SELECT COUNT(*) FROM "Question" qq WHERE qq."quizId" = q.id)
        )::int AS total_questions,
        COUNT(p.id) AS players,
        CASE
          WHEN COUNT(p.id) = 0 OR COALESCE(${SESSION_POINTS}, 0) = 0 THEN NULL
          ELSE ROUND(LEAST(AVG(p.score)::numeric * 100 / ${SESSION_POINTS}, 100), 1)::float
        END AS avg_accuracy
      FROM "HostedQuizzes" h
      JOIN "Quiz" q ON q.id = h."quizId"
      LEFT JOIN "QuizPlayer" p ON p.host_quiz_id = h.id
      WHERE ${where}
      GROUP BY h.id, q.id
      ORDER BY h.start_date DESC, h.id
      LIMIT ${limit} OFFSET ${skip}`,
    prisma.$queryRaw<{ total: bigint }[]>`
      SELECT COUNT(*) AS total FROM "HostedQuizzes" h WHERE ${where}`,
  ]);

  return {
    total: Number(totalRows[0]?.total ?? 0),
    sessions: rows.map((r) => ({
      id: r.id,
      start_date: r.start_date,
      status: r.status,
      quiz: {
        id: r.quizId,
        title: r.title,
        thumbnails: r.thumbnails,
        difficulty: r.difficulty,
        totalQuestions: r.total_questions,
      },
      playersCount: Number(r.players),
      avgAccuracy: r.avg_accuracy,
    })),
  };
}

// numbers for the cards above the history table
export async function getHostingMetrics(hostId: string, range: Range) {
  const where = sessionWhere(hostId, range);
  const [agg, liveNow] = await Promise.all([
    prisma.$queryRaw<{ players: bigint; avg_accuracy: number | null }[]>`
      WITH s AS (
        SELECT h.id, ${SESSION_POINTS} AS points
        FROM "HostedQuizzes" h
        WHERE ${where}
      )
      SELECT
        COUNT(p.id) AS players,
        -- every player weighs the same: total points scored / total points possible
        CASE
          WHEN COALESCE(SUM(s.points), 0) = 0 THEN NULL
          ELSE ROUND(LEAST(SUM(p.score)::numeric * 100 / SUM(s.points), 100), 1)::float
        END AS avg_accuracy
      FROM s
      JOIN "QuizPlayer" p ON p.host_quiz_id = s.id`,
    // "Live Now" is about right now, so it ignores the date filter
    prisma.hostedQuizzes.count({ where: { hostId, status: "live" } }),
  ]);

  const row = agg[0];
  // sessions without players aren't in the joined rows above, count them separately
  const totalSessions = await prisma.hostedQuizzes.count({
    where: {
      hostId,
      start_date: {
        ...(range.gte && { gte: range.gte }),
        ...(range.lte && { lte: range.lte }),
      },
    },
  });

  return {
    totalSessions,
    totalPlayers: Number(row?.players ?? 0),
    avgAccuracy: row?.avg_accuracy ?? null,
    liveNow,
  };
}
