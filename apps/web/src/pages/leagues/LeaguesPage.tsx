import { useEffect, useRef } from "react";
import { motion } from "motion/react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Crown, Lectern, Plus, Trophy, Zap } from "lucide-react";
import {
  FirstRank,
  SecondRank,
  ThirdRank,
} from "@repo/ui/components/icons/Badges";
import {
  useGetLeagueLeaderboard,
  useGetLeagues,
  type LeagueId,
} from "../../queries/reactQueries";
import useShowLoader from "../../hooks/useShowLoader";
import useErrorStore from "../../stores/errorStore";
import Pagination from "../../components/list/Pagination";
import QuizCardSkeleton from "../LoadingComponents/CardSkeleton";
import ErrorPage from "../ErrorPages/ErrorPage";

const LEAGUE_IDS: LeagueId[] = ["bronze", "silver", "gold", "platinum", "diamond"];

// accent colour per league (used for the small medal dot)
const LEAGUE_COLOR: Record<LeagueId, string> = {
  bronze: "#b0773f",
  silver: "#9ea3a8",
  gold: "#e0a526",
  platinum: "#7fb7c9",
  diamond: "#ff319f",
};

const range = (min: number, max: number | null) =>
  max === null ? `${min}+ pts` : `${min}–${max} pts`;

const rankBadge = (rank: number) => {
  if (rank === 1) return <FirstRank />;
  if (rank === 2) return <SecondRank />;
  if (rank === 3) return <ThirdRank />;
  return `#${rank}`;
};

// /home/leagues — creator leagues by score (quizzes created x10 + sessions hosted x5)
export default function LeaguesPage() {
  const navigate = useNavigate();
  const setError = useErrorStore((s) => s.setError);
  const [params, setParams] = useSearchParams();
  const tableRef = useRef<HTMLDivElement>(null);

  const leagueParam = params.get("league") as LeagueId | null;
  const selected = leagueParam && LEAGUE_IDS.includes(leagueParam) ? leagueParam : undefined;
  const pageRaw = Number(params.get("page"));
  const page = Number.isInteger(pageRaw) && pageRaw > 0 ? pageRaw : 1;

  const overview = useShowLoader(useGetLeagues(), 500);
  const board = useGetLeagueLeaderboard(selected, page);
  const shownLeague = selected ?? board.data?.league ?? overview.data?.me.league;

  function selectLeague(id: LeagueId) {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (id === overview.data?.me.league) next.delete("league");
        else next.set("league", id);
        next.delete("page");
        return next;
      },
      { replace: true },
    );
  }

  function setPage(p: number) {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      if (p <= 1) next.delete("page");
      else next.set("page", String(p));
      return next;
    });
  }

  const totalPages = board.data?.meta.totalPages;
  useEffect(() => {
    if (totalPages && page > totalPages) setPage(totalPages);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [totalPages, page]);

  const lastPage = useRef(page);
  useEffect(() => {
    if (lastPage.current === page) return;
    lastPage.current = page;
    tableRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [page]);

  const failed = !!overview.error && !overview.data;
  useEffect(() => {
    if (failed) {
      setError("page", "Server Error", "Something went wrong while loading leagues");
    }
  }, [failed, setError]);

  if (overview.isLoading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 py-6">
        {[...Array(3)].map((_, i) => (
          <QuizCardSkeleton key={i} />
        ))}
      </div>
    );
  }
  if (failed || !overview.data) return <ErrorPage />;

  const { me, tiers } = overview.data;
  const shownTier = tiers.find((t) => t.id === shownLeague);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
    >
      <div className="text-text-body py-3">
        {/* header */}
        <div className="py-5">
          <div className="mb-16 relative">
            <div className="absolute -left-8 top-0 w-1 h-28 bg-pink"></div>
            <h2 className="font-logo-secondary font-bold text-5xl text-primary mb-4 tracking-tight">
              Leagues
            </h2>
            <p className="max-w-xl leading-relaxed ">
              Every quiz you create earns 10 points and every session you host
              with players earns 5. Climb from Bronze to Diamond — standings
              update every night.
            </p>
          </div>
        </div>

        {/* my league + how to climb */}
        <div className="grid grid-cols-12 gap-8 mb-12">
          <div
            style={{
              background: "linear-gradient(135deg, #3b142a 0%, #b07993 100%)",
            }}
            className="col-span-12 lg:col-span-8 p-8 rounded-xl text-white relative overflow-hidden"
          >
            <div className="relative z-10">
              <h4 className="font-bold text-sm uppercase tracking-widest opacity-80 mb-4">
                Your League
              </h4>
              <div className="flex items-end gap-4 mb-6 flex-wrap">
                <span className="font-logo-secondary text-5xl font-bold">
                  {me.leagueName}
                </span>
                <span className="text-white/70 mb-1">
                  {me.score} pts
                  {me.leagueRank ? ` · #${me.leagueRank} of ${me.leagueSize} in ${me.leagueName}` : ""}
                </span>
              </div>
              <div className="mb-2 flex justify-between text-xs font-bold uppercase tracking-widest text-white/70">
                <span>{me.leagueName}</span>
                <span>{me.nextLeagueName ?? "Top league"}</span>
              </div>
              <div
                className="h-2.5 bg-white/15 rounded-full overflow-hidden mb-3"
                role="progressbar"
                aria-valuenow={me.progress}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className="h-full bg-pink rounded-full transition-all duration-700"
                  style={{ width: `${me.progress}%` }}
                />
              </div>
              <p className="text-sm text-white/80 mb-8">
                {me.nextLeagueName
                  ? `${me.pointsToNext} pts to ${me.nextLeagueName}`
                  : "You're in the top league. Keep it up!"}
              </p>
              <div className="grid grid-cols-3 gap-4">
                <div className="border-t border-white/10 pt-3">
                  <p className="text-white/60 text-xs uppercase tracking-widest">Quizzes</p>
                  <p className="text-2xl font-bold font-logo-secondary">{me.quizzesCreated}</p>
                </div>
                <div className="border-t border-white/10 pt-3">
                  <p className="text-white/60 text-xs uppercase tracking-widest">Sessions</p>
                  <p className="text-2xl font-bold font-logo-secondary">{me.sessionsHosted}</p>
                </div>
                <div className="border-t border-white/10 pt-3">
                  <p className="text-white/60 text-xs uppercase tracking-widest">Global Rank</p>
                  <p className="text-2xl font-bold font-logo-secondary">
                    {me.globalRank ? `#${me.globalRank}` : "–"}
                  </p>
                </div>
              </div>
            </div>
            <span className="absolute -bottom-6 -right-6 opacity-10">
              <Crown className="w-48 h-48" />
            </span>
          </div>

          <div className="col-span-12 lg:col-span-4 bg-[#f0eee5] p-8 rounded-xl">
            <div className="flex justify-between items-center mb-6">
              <h4 className="font-bold text-primary">How to climb</h4>
              <span className="text-[#504448]">
                <Zap />
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3">
              <button
                type="button"
                onClick={() => navigate("/home/create-quiz")}
                className="flex items-center gap-4 p-4 bg-white rounded-lg text-left"
              >
                <div className="w-10 h-10 rounded-full bg-[#e7e3ce] flex items-center justify-center text-primary">
                  <Plus />
                </div>
                <div>
                  <p className="font-bold text-sm text-primary">Create a quiz</p>
                  <p className="text-[10px] text-[#504448]">+10 pts each</p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => navigate("/home/your-quizzes")}
                className="flex items-center gap-4 p-4 bg-white rounded-lg text-left"
              >
                <div className="w-10 h-10 rounded-full bg-[#e7e3ce] flex items-center justify-center text-pink">
                  <Lectern />
                </div>
                <div>
                  <p className="font-bold text-sm text-primary">Host a session</p>
                  <p className="text-[10px] text-[#504448]">
                    +5 pts when at least one player joins
                  </p>
                </div>
              </button>
            </div>
          </div>
        </div>

        {/* tiers */}
        <div
          role="tablist"
          aria-label="Leagues"
          className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-10"
        >
          {tiers.map((tier) => {
            const active = tier.id === shownLeague;
            const mine = tier.id === me.league;
            return (
              <button
                key={tier.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => selectLeague(tier.id)}
                className={`p-5 rounded-xl text-left transition-all ${
                  active
                    ? "bg-primary text-white shadow-lg"
                    : "bg-white text-primary shadow-sm hover:border-l-4 hover:border-[#ffd9e4]"
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="flex items-center gap-2 font-bold">
                    <span
                      className="w-3 h-3 rounded-full"
                      style={{ background: LEAGUE_COLOR[tier.id] }}
                    />
                    {tier.name}
                  </span>
                  {mine && (
                    <span
                      className={`text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full ${
                        active ? "bg-pink text-white" : "bg-[#ffd9e4] text-[#8c0053]"
                      }`}
                    >
                      You
                    </span>
                  )}
                </div>
                <p className={`text-xs ${active ? "text-white/70" : "text-[#504448]"}`}>
                  {range(tier.min, tier.max)}
                </p>
                <p className={`text-xs mt-1 ${active ? "text-white/70" : "text-[#504448]"}`}>
                  {tier.members} creator{tier.members === 1 ? "" : "s"}
                </p>
              </button>
            );
          })}
        </div>

        {/* leaderboard */}
        <div ref={tableRef} className="scroll-mt-6">
          <h3 className="text-2xl font-logo-secondary italic font-bold text-primary mb-6 flex items-center gap-2">
            <Trophy className="w-6 h-6" />
            {shownTier?.name ?? ""} League
          </h3>
          <div className="bg-[#f6f4eb] rounded-xl overflow-hidden border border-[#d3c2c8]/10 ">
            <table
              aria-busy={board.isPlaceholderData}
              className={`w-full text-left border-collapse transition-opacity ${
                board.isPlaceholderData ? "opacity-60" : ""
              }`}
            >
              <thead>
                <tr className="bg-[#eae8df]">
                  {["Global Rank", "Creator", "Score", "Quizzes", "Sessions"].map((h) => (
                    <th
                      key={h}
                      className="px-8 py-5 text-xs font-bold uppercase tracking-widest text-[#504448]"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#d3c2c8]/10">
                {!board.data ? (
                  <tr className="bg-white">
                    <td colSpan={5} className="px-8 py-10 text-center text-[#504448]">
                      Loading...
                    </td>
                  </tr>
                ) : board.data.data.length === 0 ? (
                  <tr className="bg-white">
                    <td colSpan={5} className="px-8 py-12 text-center font-bold text-primary">
                      Nobody has reached {shownTier?.name} yet — be the first!
                    </td>
                  </tr>
                ) : (
                  board.data.data.map((m) => (
                    <tr
                      key={m.id}
                      className={`transition-colors ${
                        m.isMe ? "bg-[#ffd9e4]/40" : "bg-white hover:bg-[#fbf9f0]"
                      }`}
                    >
                      <td className="px-8 py-5 font-logo-secondary font-bold text-lg text-primary">
                        {rankBadge(m.rank)}
                      </td>
                      <td className="px-8 py-5">
                        <Link
                          to={`/u/${m.id}`}
                          className="flex items-center gap-3 group"
                        >
                          <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-xs font-bold text-primary">
                            {m.username.charAt(0).toUpperCase()}
                          </div>
                          <span className="font-bold text-primary group-hover:text-pink transition-colors">
                            {m.username}
                          </span>
                          {m.isMe && (
                            <span className="text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full bg-pink text-white">
                              You
                            </span>
                          )}
                        </Link>
                      </td>
                      <td className="px-8 py-5 font-semibold text-primary">{m.score} pts</td>
                      <td className="px-8 py-5 text-[#504448]">{m.quizzesCreated}</td>
                      <td className="px-8 py-5 text-[#504448]">{m.sessionsHosted}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            {board.data && (
              <Pagination
                meta={board.data.meta}
                onPageChange={setPage}
                itemLabel="creators"
              />
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
}
