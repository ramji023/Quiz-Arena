import { prisma } from "@repo/database"; // import prisma client instance from @repo/database package
import { getAllCreatorScores, type CreatorScore } from "./stats.model";

/*
 * Leagues are tiers over the creator score
 * (quizzes created x 10 + sessions hosted with players x 5).
 * They are derived, so nobody has to set them up; a nightly job stores each
 * user's league and notifies them when they move up or down.
 */
export const LEAGUES = [
  { id: "bronze", name: "Bronze", min: 0 },
  { id: "silver", name: "Silver", min: 50 },
  { id: "gold", name: "Gold", min: 150 },
  { id: "platinum", name: "Platinum", min: 400 },
  { id: "diamond", name: "Diamond", min: 900 },
] as const;
export type LeagueId = (typeof LEAGUES)[number]["id"];

const indexOf = (id: string) => LEAGUES.findIndex((l) => l.id === id);

export function leagueForScore(score: number): LeagueId {
  let current: LeagueId = "bronze";
  for (const league of LEAGUES) if (score >= league.min) current = league.id;
  return current;
}

// where a score sits inside its league, and how far the next one is
export function leagueProgress(score: number) {
  const id = leagueForScore(score);
  const i = indexOf(id);
  const current = LEAGUES[i]!;
  const next = LEAGUES[i + 1] ?? null;
  return {
    league: id,
    leagueName: current.name,
    min: current.min,
    max: next ? next.min - 1 : null, // null = top league
    nextLeague: next?.id ?? null,
    nextLeagueName: next?.name ?? null,
    pointsToNext: next ? next.min - score : 0,
    progress: next
      ? Math.round(((score - current.min) / (next.min - current.min)) * 100)
      : 100,
  };
}

/*
 * nightly: store everyone's league and notify movers.
 * First assignment (league was null) is silent.
 */
export async function updateLeagues() {
  const scores = await getAllCreatorScores();
  let promoted = 0;
  let demoted = 0;
  let assigned = 0;

  for (const user of scores) {
    const league = leagueForScore(user.score);
    if (user.storedLeague === league) continue;

    await prisma.user.update({ where: { id: user.id }, data: { league } });
    if (!user.storedLeague) {
      assigned++;
      continue;
    }
    const up = indexOf(league) > indexOf(user.storedLeague);
    up ? promoted++ : demoted++;
    const name = LEAGUES[indexOf(league)]!.name;
    await prisma.notification.create({
      data: {
        userId: user.id,
        type: "LEAGUE_CHANGE",
        title: up ? `Promoted to ${name} League!` : `You moved to ${name} League`,
        body: up
          ? `Your score of ${user.score} earned you a place in ${name}. Keep creating and hosting!`
          : `Your score is now ${user.score}. Host a few sessions to climb back up.`,
        link: "/home/leagues",
      },
    });
  }

  console.log(
    `[leagues] ${assigned} assigned, ${promoted} promoted, ${demoted} demoted`,
  );
  return { assigned, promoted, demoted };
}

const publicRow = (u: CreatorScore, me: string) => ({
  id: u.id,
  username: u.username,
  rank: u.rank,
  score: u.score,
  quizzesCreated: u.quizzesCreated,
  sessionsHosted: u.sessionsHosted,
  isMe: u.id === me,
});

// my league card + the 5 tiers with member counts
export async function getLeagueOverview(userId: string) {
  const scores = await getAllCreatorScores();
  const me = scores.find((s) => s.id === userId);
  const counts = new Map<string, number>();
  for (const s of scores) {
    const id = leagueForScore(s.score);
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const score = me?.score ?? 0;
  const progress = leagueProgress(score);
  const inMyLeague = scores.filter(
    (s) => leagueForScore(s.score) === progress.league,
  );
  return {
    me: {
      ...progress,
      score,
      quizzesCreated: me?.quizzesCreated ?? 0,
      sessionsHosted: me?.sessionsHosted ?? 0,
      globalRank: me?.rank ?? null,
      totalUsers: scores.length,
      leagueRank: me ? inMyLeague.findIndex((s) => s.id === me.id) + 1 : null,
      leagueSize: inMyLeague.length,
    },
    tiers: LEAGUES.map((l, i) => ({
      id: l.id,
      name: l.name,
      min: l.min,
      max: LEAGUES[i + 1] ? LEAGUES[i + 1]!.min - 1 : null,
      members: counts.get(l.id) ?? 0,
    })),
  };
}

// one league's leaderboard (global rank kept), paginated
export async function getLeagueLeaderboard(
  userId: string,
  league: LeagueId,
  skip: number,
  limit: number,
) {
  const scores = await getAllCreatorScores();
  const members = scores.filter((s) => leagueForScore(s.score) === league);
  return {
    rows: members.slice(skip, skip + limit).map((u) => publicRow(u, userId)),
    total: members.length,
  };
}
