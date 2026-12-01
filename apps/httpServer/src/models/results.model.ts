import { randomBytes } from "crypto";
import { prisma, Prisma } from "@repo/database"; // import prisma client instance from @repo/database package

const sessionInclude = {
  quiz_id: {
    select: {
      id: true,
      title: true,
      description: true,
      thumbnails: true,
      difficulty: true,
      questions: { select: { points: true } },
    },
  },
  players: {
    select: {
      fullName: true,
      score: true,
      correctAnswers: true,
      answeredCount: true,
    },
  },
} satisfies Prisma.HostedQuizzesInclude;

type SessionWithPlayers = Prisma.HostedQuizzesGetPayload<{
  include: typeof sessionInclude;
}>;

const pct = (part: number, whole: number) =>
  whole > 0 ? Math.min(100, Math.round((part / whole) * 100)) : 0;

/*
 * Full results of one hosted session with a paginated leaderboard.
 * - ranks are computed over ALL players (rank 11 stays 11 on page 2),
 *   tied scores share a rank (1, 2, 2, 4)
 * - totals use the snapshot taken when the session was hosted
 */
function buildResults(
  session: SessionWithPlayers,
  { page, limit }: { page: number; limit: number },
) {
  const quiz = session.quiz_id;
  const totalQuizPoints =
    session.totalPoints ?? quiz.questions.reduce((sum, q) => sum + q.points, 0);
  const totalQuestions = session.totalQuestions ?? quiz.questions.length;
  const tracked = session.answersTracked;

  // rank everyone
  const sorted = [...session.players].sort(
    (a, b) =>
      b.score - a.score ||
      b.correctAnswers - a.correctAnswers ||
      a.fullName.localeCompare(b.fullName),
  );
  let previousScore: number | null = null;
  let previousRank = 0;
  const ranked = sorted.map((p, index) => {
    const rank = p.score === previousScore ? previousRank : index + 1;
    previousScore = p.score;
    previousRank = rank;
    return {
      rank,
      fullName: p.fullName,
      score: p.score,
      percentage: pct(p.score, totalQuizPoints),
      // null when this session predates answer tracking
      correctAnswers: tracked ? p.correctAnswers : null,
      answeredCount: tracked ? p.answeredCount : null,
    };
  });

  const totalPlayers = ranked.length;
  const totalScore = session.players.reduce((sum, p) => sum + p.score, 0);
  const averageScore = totalPlayers > 0 ? totalScore / totalPlayers : 0;
  const completed = session.players.filter(
    (p) => totalQuestions > 0 && p.answeredCount >= totalQuestions,
  ).length;

  const totalPages = Math.max(1, Math.ceil(totalPlayers / limit));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * limit;

  return {
    id: session.id,
    quizid: quiz.id,
    title: quiz.title,
    description: quiz.description,
    thumbnails: quiz.thumbnails,
    difficulty: quiz.difficulty,
    start_date: session.start_date,
    status: session.status,
    totalQuestions,
    totalQuizPoints,
    answersTracked: tracked,
    players: ranked.slice(start, start + limit),
    playersMeta: { page: safePage, limit, total: totalPlayers, totalPages },
    stats: {
      totalPlayers,
      averageScore: Math.round(averageScore),
      averagePercentage: pct(averageScore, totalQuizPoints),
      // % of players who answered every question (null for old sessions)
      completionRate:
        tracked && totalPlayers > 0 ? pct(completed, totalPlayers) : null,
    },
  };
}

// results for the host (null if missing; caller checks ownership via hostId)
export async function findSessionResults(
  hostQuizId: string,
  paging: { page: number; limit: number },
) {
  const session = await prisma.hostedQuizzes.findUnique({
    where: { id: hostQuizId },
    include: sessionInclude,
  });
  if (!session) return null;
  return {
    hostId: session.hostId,
    shareToken: session.shareToken,
    results: buildResults(session, paging),
  };
}

// results by public share token (read-only page)
export async function findSharedResults(
  shareToken: string,
  paging: { page: number; limit: number },
) {
  const session = await prisma.hostedQuizzes.findUnique({
    where: { shareToken },
    include: {
      ...sessionInclude,
      hostedBy: { select: { username: true } },
    },
  });
  if (!session) return null;
  return {
    ...buildResults(session, paging),
    hostedBy: session.hostedBy.username,
  };
}

// create (once) and return the session's public share token
export async function ensureShareToken(hostQuizId: string) {
  const existing = await prisma.hostedQuizzes.findUnique({
    where: { id: hostQuizId },
    select: { shareToken: true },
  });
  if (existing?.shareToken) return existing.shareToken;
  const token = randomBytes(18).toString("base64url"); // 24 url-safe chars
  const updated = await prisma.hostedQuizzes.update({
    where: { id: hostQuizId },
    data: { shareToken: token },
    select: { shareToken: true },
  });
  return updated.shareToken!;
}

// stop sharing: the old link stops working
export async function revokeShareToken(hostQuizId: string) {
  await prisma.hostedQuizzes.update({
    where: { id: hostQuizId },
    data: { shareToken: null },
  });
}
