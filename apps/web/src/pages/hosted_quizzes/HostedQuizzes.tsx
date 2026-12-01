import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  useGetHostedSessions,
  useGetHostingMetrics,
  type HostingMetrics,
} from "../../queries/reactQueries";
import QuizCardSkeleton from "../LoadingComponents/CardSkeleton";
import useShowLoader from "../../hooks/useShowLoader";
import ErrorPage from "../ErrorPages/ErrorPage";
import useErrorStore from "../../stores/errorStore";
import useListParams from "../../hooks/useListParams";
import { localDayBound } from "../../hooks/useListParams";
import DateRangeFilter from "../../components/list/DateRangeFilter";
import Pagination from "../../components/list/Pagination";

const PAGE_SIZE = 10;

export default function HostedQuizzes() {
  const navigate = useNavigate();
  const setError = useErrorStore((s) => s.setError);
  const list = useListParams({ sorts: ["newest"] as const });
  const { page, setPage, range, from, to } = list;
  const tableRef = useRef<HTMLDivElement>(null);

  // the API gets the user's local day bounds for a custom range
  const rangeParams = {
    ...(range !== "all" && { range }),
    ...(range === "custom" && from && { from: localDayBound(from, "start") }),
    ...(range === "custom" && to && { to: localDayBound(to, "end") }),
  };
  const sessionsQuery = useGetHostedSessions({
    page,
    limit: PAGE_SIZE,
    ...rangeParams,
  });
  const { data, isLoading, error, isPlaceholderData } = useShowLoader(
    sessionsQuery,
    500,
  );
  const metricsQuery = useGetHostingMetrics(rangeParams);

  // navigate to HostQuiz component
  function navigation(id: string) {
    navigate(`/home/hostQuiz/${id}`);
  }

  // page beyond the last one -> last page
  const totalPages = data?.meta.totalPages;
  useEffect(() => {
    if (totalPages && page > totalPages) setPage(totalPages);
  }, [totalPages, page, setPage]);

  // keep the table in view when paging
  const lastPage = useRef(page);
  useEffect(() => {
    if (lastPage.current === page) return;
    lastPage.current = page;
    tableRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [page]);

  // fill the error page text (in an effect, not during render)
  useEffect(() => {
    if (error) {
      setError(
        "page",
        "Server Error",
        "Something went wrong while processing Hosted Quizzes",
      );
    }
  }, [error, setError]);

  if (isLoading) {
    return (
      <>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 py-6">
          {[...Array(8)].map((_, i) => (
            <QuizCardSkeleton key={i} />
          ))}
        </div>
      </>
    );
  }

  // if there is something wrong
  if (error && !data) {
    return <ErrorPage />;
  }

  if (data) {
    const isFiltered = range !== "all";
    const neverHosted = !isFiltered && data.meta.total === 0;
    return (
      <>
        <div className="text-text-body py-3">
          <SubSection />
          <QuizMetricsSection metrics={metricsQuery.data} />
          {neverHosted ? (
            <>
              <div className=" text-2xl text-center">
                You haven't played any Quiz yet.
              </div>
            </>
          ) : (
            <>
              {/* filter section  */}
              <div
                ref={tableRef}
                className="flex justify-between items-center mb-6 scroll-mt-6"
              >
                <DateRangeFilter
                  range={range}
                  from={from}
                  to={to}
                  onChange={list.setRange}
                />
              </div>

              {/* sessions data  */}
              <div className="bg-[#f6f4eb] rounded-xl overflow-hidden border border-[#d3c2c8]/10 ">
                <table
                  aria-busy={isPlaceholderData}
                  className={`w-full text-left border-collapse transition-opacity ${
                    isPlaceholderData ? "opacity-60" : ""
                  }`}
                >
                  <thead>
                    <tr className="bg-[#eae8df]">
                      <th className="px-8 py-5 text-xs font-bold uppercase tracking-widest text-[#504448] ">
                        Quiz Title
                      </th>
                      <th className="px-6 py-5 text-xs font-bold uppercase tracking-widest text-[#504448] ">
                        Date Hosted
                      </th>
                      <th className="px-6 py-5 text-xs font-bold uppercase tracking-widest text-[#504448] ">
                        Players
                      </th>
                      <th className="px-6 py-5 text-xs font-bold uppercase tracking-widest text-[#504448] ">
                        Avg. Accuracy
                      </th>
                      <th className="px-6 py-5 text-xs font-bold uppercase tracking-widest text-[#504448] ">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#d3c2c8]/10">
                    {data.data.length === 0 ? (
                      <tr className="bg-white">
                        <td colSpan={5} className="px-8 py-12 text-center">
                          <p className="font-bold text-primary mb-4">
                            No sessions in this period.
                          </p>
                          <button
                            type="button"
                            onClick={() => list.setRange("all")}
                            className="px-4 py-2 bg-primary text-white text-xs font-bold rounded-full hover:bg-[#1f0113] transition-colors active:scale-95"
                          >
                            Show all sessions
                          </button>
                        </td>
                      </tr>
                    ) : (
                      data.data.map((session) => (
                        <tr
                          key={session.id}
                          className="bg-white hover:bg-[#fbf9f0] transition-colors group"
                        >
                          <td className="px-8 py-6 ">
                            <div>
                              <p className="font-bold text-primary leading-tight flex items-center gap-2">
                                {session.quiz.title}
                                {session.status === "live" && (
                                  <span className="px-2 py-0.5 bg-pink text-white text-[10px] font-bold uppercase rounded-full tracking-widest">
                                    Live
                                  </span>
                                )}
                              </p>
                              <p className="text-xs text-[#504448] mt-1 capitalize">
                                {" "}
                                Difficulty: {session.quiz.difficulty} .{" "}
                                {session.quiz.totalQuestions} Questions
                              </p>
                            </div>
                          </td>
                          <td className="px-6 py-6 text-sm text-[#504448] ">
                            {new Date(session.start_date).toLocaleString(
                              "en-US",
                              {
                                year: "numeric",
                                month: "short",
                                day: "numeric",
                              },
                            )}
                            <br />
                            <span className="text-[10px] opacity-60">
                              {new Date(session.start_date).toLocaleString(
                                "en-US",
                                {
                                  hour: "numeric",
                                  minute: "2-digit",
                                },
                              )}
                            </span>
                          </td>
                          <td className="px-6 py-6 ">
                            <span className="text-sm font-bold text-primary">
                              {session.playersCount}
                            </span>
                          </td>
                          <td className="px-6 py-6 ">
                            <div className="flex flex-col items-center gap-2">
                              <span className="text-sm font-bold text-primary">
                                {session.avgAccuracy === null
                                  ? "—"
                                  : `${Math.round(session.avgAccuracy)}%`}
                              </span>
                              <div className="w-24 h-1.5 bg-[#e7e3ce] rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-[#ffd9e4]"
                                  style={{
                                    width: `${session.avgAccuracy ?? 0}%`,
                                  }}
                                ></div>
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-6 ">
                            <button
                              onClick={() => {
                                navigation(session.id);
                              }}
                              className="px-4 py-2 bg-primary text-white text-xs font-bold rounded-full hover:bg-[#1f0113] transition-colors active:scale-95"
                            >
                              View Result
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
                <Pagination
                  meta={data.meta}
                  onPageChange={setPage}
                  itemLabel="sessions"
                />
              </div>
            </>
          )}
        </div>
      </>
    );
  }
}

function SubSection() {
  return (
    <>
      <div className="py-5">
        <div className="mb-16 relative">
          <div className="absolute -left-8 top-0 w-1 h-28 bg-pink"></div>
          <h2 className="font-logo-secondary font-bold text-5xl text-primary mb-4 tracking-tight">
            Hosted Quizzes
          </h2>
          <p className="max-w-md leading-relaxed ">
            Track Performance and engagement from your live arenas. Review
            historical data to improve your next session.
          </p>
        </div>
      </div>
    </>
  );
}

function QuizMetricsSection({ metrics }: { metrics?: HostingMetrics }) {
  const value = (v: string | number | undefined) => (metrics ? v : "–");
  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-12 transition-colors duration-500">
        <div className="bg-white p-6 rounded-xl shadow-sm hover:border-l-4 hover:border-[#ffd9e4] transition-transform duration-500">
          <p className="text-sm font-bold text-[#504448] uppercase tracking-wider mb-1">
            Total Sessions
          </p>
          <p className="text-3xl font-headline font-bold text-primary">
            {value(metrics?.totalSessions.toLocaleString())}
          </p>
        </div>
        <div className="bg-white p-6 rounded-xl shadow-sm hover:border-l-4 hover:border-[#ffd9e4] ">
          <p className="text-sm font-bold text-[#504448] uppercase tracking-wider mb-1">
            Total Players
          </p>
          <p className="text-3xl font-headline font-bold text-primary">
            {value(metrics?.totalPlayers.toLocaleString())}
          </p>
        </div>
        <div className="bg-white p-6 rounded-xl shadow-sm hover:border-l-4 hover:border-[#ffd9e4] ">
          <p className="text-sm font-bold text-[#504448] uppercase tracking-wider mb-1">
            Avg. Accuracy
          </p>
          <p className="text-3xl font-headline font-bold text-primary">
            {value(
              metrics?.avgAccuracy === null
                ? "—"
                : `${metrics?.avgAccuracy?.toFixed(1)}%`,
            )}
          </p>
        </div>
        <div className="bg-primary p-6 rounded-xl shadow-lg relative group overflow-hidden ">
          <p className="text-sm font-bold text-[#e7e3ce] uppercase tracking-wider mb-1">
            Live Now
          </p>
          <p className="text-3xl font-headline font-bold text-white">
            {value(
              `${metrics?.liveNow} Arena${metrics?.liveNow === 1 ? "" : "s"}`,
            )}
          </p>
        </div>
      </div>
    </>
  );
}
