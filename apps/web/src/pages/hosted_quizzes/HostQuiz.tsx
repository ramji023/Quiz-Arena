import { useEffect, useRef, type ReactNode } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  MoveLeft,
  Calendar,
  Share2,
  Clock,
  CircleQuestionMark,
  RotateCcw,
  Link2Off,
  Copy,
} from "lucide-react";
import {
  FirstRank,
  SecondRank,
  ThirdRank,
} from "@repo/ui/components/icons/Badges";
import {
  useGetHostQuiz,
  useShareSession,
  useUnshareSession,
} from "../../queries/reactQueries";
import HostQuizSkeleton from "../LoadingComponents/HostQuizSkeleton";
import useShowLoader from "../../hooks/useShowLoader";
import ErrorPage from "../ErrorPages/ErrorPage";
import useErrorStore from "../../stores/errorStore";
import useSuccessStore from "../../stores/SuccessStore";
import useListParams from "../../hooks/useListParams";
import useStartHosting from "../../hooks/useStartHosting";
import Pagination from "../../components/list/Pagination";
import { copyText } from "../../utils/format";
import type { HostQuiz } from "../../types/quizForm";

const shareUrl = (token: string) => `${window.location.origin}/results/${token}`;

// /home/hostQuiz/:quizId — results of a session you hosted
export default function QuizResults() {
  const navigate = useNavigate();
  const { quizId } = useParams(); // hosted session id
  const { page, setPage } = useListParams({ sorts: ["rank"] as const });
  const query = useGetHostQuiz(quizId, page);
  const { data, isLoading, error, isPlaceholderData } = useShowLoader(
    query,
    600,
  );
  const setError = useErrorStore((s) => s.setError);
  const setMessage = useSuccessStore((s) => s.setMessage);
  const share = useShareSession(quizId ?? "");
  const unshare = useUnshareSession(quizId ?? "");
  const { startHosting, pendingId } = useStartHosting();

  // fill the error page text (in an effect, not during render)
  const failed = !quizId || (!!error && !data);
  useEffect(() => {
    if (!failed) return;
    const status = (error as { response?: { status?: number } } | null)
      ?.response?.status;
    setError(
      "page",
      status === 403 ? "Not Allowed" : "Server Error",
      status === 403
        ? "You can only view results of sessions you hosted"
        : "Something went wrong while processing Hosted Quizzes",
    );
  }, [failed, error, setError]);

  // page beyond the last one -> last page
  const totalPages = data?.playersMeta.totalPages;
  useEffect(() => {
    if (totalPages && page > totalPages) setPage(totalPages);
  }, [totalPages, page, setPage]);

  // Share Analytics: create the public link, then share or copy it
  async function handleShare() {
    if (!data) return;
    try {
      const token = data.shareToken ?? (await share.mutateAsync());
      const url = shareUrl(token);
      if (navigator.share) {
        try {
          await navigator.share({
            title: `${data.title} — results`,
            text: `Results of "${data.title}" on QuizArena`,
            url,
          });
          return;
        } catch (err) {
          // user closed the share sheet -> nothing to do
          if ((err as Error)?.name === "AbortError") return;
        }
      }
      if (await copyText(url)) setMessage("Analytics link copied!");
    } catch {
      setError("notification", "Server Error", "Couldn't create a share link");
    }
  }

  async function handleCopyLink() {
    if (data?.shareToken && (await copyText(shareUrl(data.shareToken)))) {
      setMessage("Analytics link copied!");
    }
  }

  function handleStopSharing() {
    unshare.mutate(undefined, {
      onSuccess: () => setMessage("Sharing stopped — the old link no longer works"),
      onError: () =>
        setError("notification", "Server Error", "Couldn't turn the link off"),
    });
  }

  if (failed) return <ErrorPage />;
  if (isLoading || !data) return <HostQuizSkeleton />;

  return (
    <ResultsView
      data={data}
      loadingPage={isPlaceholderData}
      onPageChange={setPage}
      onBack={() => navigate(-1)}
      actions={
        <div className="flex flex-col items-end gap-2">
          <div className="flex gap-3">
            <button
              type="button"
              onClick={handleShare}
              disabled={share.isPending}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white text-primary border border-[#d3c2c8]/20  hover:bg-[#f0eee5] transition-colors text-sm font-semibold disabled:opacity-60"
            >
              <span>
                <Share2 />
              </span>
              {share.isPending ? "Preparing..." : "Share Analytics"}
            </button>
            <button
              type="button"
              onClick={() => startHosting(data.quizid)}
              disabled={!!pendingId}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-[#e7e3ce] border border-[#d3c2c8]/20  hover:opacity-90 transition-opacity text-sm font-semibold disabled:opacity-60"
            >
              <span>
                <RotateCcw />
              </span>
              {pendingId ? "Loading..." : "Re-Play"}
            </button>
          </div>
          {data.shareToken && (
            <div className="flex items-center gap-3 text-xs text-[#504448]">
              <span>Public link is on</span>
              <button
                type="button"
                onClick={handleCopyLink}
                className="flex items-center gap-1 font-bold text-primary hover:text-pink transition-colors"
              >
                <Copy className="w-3.5 h-3.5" /> Copy
              </button>
              <button
                type="button"
                onClick={handleStopSharing}
                disabled={unshare.isPending}
                className="flex items-center gap-1 font-bold text-primary hover:text-pink transition-colors disabled:opacity-60"
              >
                <Link2Off className="w-3.5 h-3.5" /> Stop sharing
              </button>
            </div>
          )}
        </div>
      }
    />
  );
}

const getRankBadge = (rank: number) => {
  if (rank === 1) return <FirstRank />;
  if (rank === 2) return <SecondRank />;
  if (rank === 3) return <ThirdRank />;
  return rank;
};

const formatDate = (dateString: string) =>
  new Date(dateString).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

// the "Performance Insights" layout, shared by the host page and the public share page
export function ResultsView({
  data,
  loadingPage,
  onPageChange,
  onBack,
  actions,
  subtitle = "Detailed breakdown of your session with real-time participant data.",
}: {
  data: HostQuiz;
  loadingPage: boolean;
  onPageChange: (page: number) => void;
  onBack?: () => void;
  actions?: ReactNode;
  subtitle?: string;
}) {
  const leaderboardRef = useRef<HTMLElement>(null);
  const currentPage = data.playersMeta.page;

  // keep the leaderboard in view when paging
  const lastPage = useRef(currentPage);
  useEffect(() => {
    if (lastPage.current === currentPage) return;
    lastPage.current = currentPage;
    leaderboardRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }, [currentPage]);

  const notTracked = "Not recorded for sessions played before answer tracking was added";

  return (
    <div className="min-h-screen p-6">
      <div className="max-w-6xl mx-auto">
        {/* first Section */}
        {onBack && (
          <div
            onClick={onBack}
            role="button"
            aria-label="Go back"
            className="flex items-center justify-center w-10 h-10 rounded-full cursor-pointer hover:bg-[#3b142a]/5 transitions-colors"
          >
            <MoveLeft size={30} strokeWidth={1.5} />
          </div>
        )}
        {/* header section  */}
        <div className="flex items-start justify-between mb-6 mt-6 gap-6 flex-wrap">
          <div className="flex flex-col">
            <div>
              <span className="text-primary font-logo-secondary font-bold text-4xl tracking-tight">
                Performance Insights
              </span>
              <p className="text-[#504448] mt-2 font-body text-lg">{subtitle}</p>
            </div>
          </div>
          {actions}
        </div>

        {/* Quiz overview card  */}
        <section className="mt-10 mb-10 bg-[#f0eee5]  rounded-xl p-8 shadow flex flex-col md:flex-row gap-8 items-center border-none overflow-hidden relative">
          <div className="absolute top-0 right-0 w-64 h-64 bg-primary opacity-[0.03] rounded-full -mr-20 -mt-20"></div>
          <div className="shrink-0 relative">
            <img
              src={data.thumbnails}
              alt={data.title}
              className="w-64 h-48 object-cover rounded-xl shadow-inner"
            />
          </div>
          <div className="flex-grow space-y-4">
            <div className="flex items-center gap-4 flex-wrap">
              <h2 className="font-logo-secondary text-3xl font-bold text-primary">
                {data.title}
              </h2>
              <span className="px-3 py-1 bg-white text-[#504448] border border-[#d3c2c8]/30 rounded-full text-xs font-bold tracking-wide uppercase">
                {data.difficulty}
              </span>
              {data.status === "live" && (
                <span className="px-3 py-1 bg-pink text-white rounded-full text-xs font-bold tracking-wide uppercase">
                  Live
                </span>
              )}
            </div>
            <p className="font-body text-[#504448] max-w-2xl leading-relaxed">
              {data.description}
            </p>
            <div className="flex gap-8 pt-4 flex-wrap">
              <div className="flex items-center gap-2">
                <span className="text-pink">
                  <Calendar className="w-4 h-4" />
                </span>
                <span className="text-sm font-semibold text-primary">
                  {" "}
                  {formatDate(data.start_date)}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-pink">
                  <Clock className="w-4 h-4" />
                </span>
                <span className="text-sm font-semibold text-primary">
                  {" "}
                  {data.totalQuestions * 10} Sec. Duration
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-pink ">
                  <CircleQuestionMark className="w-4 h-4" />
                </span>
                <span className="text-sm font-semibold text-primary">
                  {data.totalQuestions} Questions
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* stats overview section  */}
        <section className="mt-10 mb-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <div className="bg-white p-8 rounded-xl shadow border-none hover:translate-y-[-4px] transition-transform duration-300">
            <p className="text-[#504448] text-sm font-medium tracking-wide mb-2 uppercase">
              Total Participants
            </p>
            <div className="flex items-end justify-between">
              <h1 className="font-logo-secondary text-4xl font-bold text-primary">
                {data.stats.totalPlayers}
              </h1>
            </div>
          </div>
          <div className="bg-white p-8 rounded-xl shadow border-none hover:translate-y-[-4px] transition-transform duration-300">
            <p className="text-[#504448] text-sm font-medium tracking-wide mb-2 uppercase">
              Average Accuracy
            </p>
            <div className="flex items-end justify-between">
              <h1 className="font-logo-secondary text-4xl font-bold text-primary">
                {data.stats.totalPlayers > 0
                  ? `${data.stats.averagePercentage}%`
                  : "—"}
              </h1>
            </div>
          </div>
          <div
            className="bg-white p-8 rounded-xl shadow border-none hover:translate-y-[-4px] transition-transform duration-300"
            title={
              data.stats.completionRate === null && !data.answersTracked
                ? notTracked
                : "Players who answered every question"
            }
          >
            <p className="text-[#504448] text-sm font-medium tracking-wide mb-2 uppercase">
              Completion Rate
            </p>
            <div className="flex items-end justify-between">
              <h1 className="font-logo-secondary text-4xl font-bold text-primary">
                {data.stats.completionRate === null
                  ? "—"
                  : `${data.stats.completionRate}%`}
              </h1>
            </div>
          </div>
        </section>

        {/* leaderboard section  */}

        <section ref={leaderboardRef} className="mt-10 mb-10 space-y-6 scroll-mt-6">
          <div className="font-logo-secondary text-2xl font-bold text-primary">
            Global Leaderboard
          </div>
          <div className="bg-[#f6f4eb] rounded-xl overflow-hidden border border-[#d3c2c8]/10 ">
            <table
              aria-busy={loadingPage}
              className={`w-full text-left border-collapse transition-opacity ${
                loadingPage ? "opacity-60" : ""
              }`}
            >
              <thead>
                <tr className="bg-[#eae8df]">
                  <th className="px-8 py-5 text-xs font-bold uppercase tracking-widest text-[#504448] ">
                    Rank
                  </th>
                  <th className="px-8 py-5 text-xs font-bold uppercase tracking-widest text-[#504448] ">
                    Player name
                  </th>
                  <th className="px-8 py-5 text-xs font-bold uppercase tracking-widest text-[#504448] ">
                    Score
                  </th>
                  <th className="px-8 py-5 text-xs font-bold uppercase tracking-widest text-[#504448] ">
                    Correct answer
                  </th>
                  <th className="px-8 py-5 text-xs font-bold uppercase tracking-widest text-[#504448] ">
                    Accuracy%
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#d3c2c8]/10">
                {data.players.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-8 py-12 text-center font-bold text-primary"
                    >
                      Nobody joined this session.
                    </td>
                  </tr>
                ) : (
                  data.players.map((player) => (
                    <tr
                      key={`${player.rank}-${player.fullName}`}
                      className="bg-[#e7e3ce]/5 hover:bg-[#fbf9f0] transition-colors group"
                    >
                      <td className="px-8 py-6 font-logo-secondary font-bold text-lg text-primary">
                        <div>
                          <span className="text-primary">
                            {" "}
                            {getRankBadge(player.rank)}
                          </span>
                        </div>
                      </td>
                      <td className="px-8 py-6 ">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-xs font-bold text-primary">
                            {player.fullName.charAt(0)}
                          </div>
                          <p className="font-bold text-primary">
                            {player.fullName}
                          </p>
                        </div>
                      </td>
                      <td className="px-8 py-6 font-semibold text-primary">
                        {player.score} pts
                      </td>
                      <td
                        className="px-8 py-6 font-medium text-[#504448]"
                        title={player.correctAnswers === null ? notTracked : undefined}
                      >
                        {player.correctAnswers === null
                          ? "—"
                          : `${player.correctAnswers}/${data.totalQuestions}`}
                      </td>
                      <td className="px-8 py-6 ">
                        <div className="flex items-center gap-2">
                          <div className="flex-grow w-24 h-1.5 bg-[#e7e3ce] rounded-full overflow-hidden">
                            <div
                              style={{ width: `${player.percentage}%` }}
                              className="h-full bg-pink"
                            ></div>
                          </div>
                          <span className="text-sm font-bold text-primary">
                            {player.percentage}
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            <Pagination
              meta={data.playersMeta}
              onPageChange={onPageChange}
              itemLabel="players"
            />
          </div>
        </section>
      </div>
    </div>
  );
}
