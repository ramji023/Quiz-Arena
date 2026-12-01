import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { useGetSharedResults } from "../../queries/reactQueries";
import useListParams from "../../hooks/useListParams";
import HostQuizSkeleton from "../LoadingComponents/HostQuizSkeleton";
import { ResultsView } from "./HostQuiz";

// /results/:token — read-only session analytics anyone with the link can open
export default function SharedResults() {
  const { token } = useParams();
  const { page, setPage } = useListParams({ sorts: ["rank"] as const });
  const { data, isLoading, error, isPlaceholderData } = useGetSharedResults(
    token,
    page,
  );

  const totalPages = data?.playersMeta.totalPages;
  useEffect(() => {
    if (totalPages && page > totalPages) setPage(totalPages);
  }, [totalPages, page, setPage]);

  // tab title shows which quiz (restored when leaving)
  useEffect(() => {
    if (!data) return;
    const previous = document.title;
    document.title = `${data.title} results · QuizArena`;
    return () => {
      document.title = previous;
    };
  }, [data]);

  if (isLoading) {
    return (
      <div className="bg-background-color pt-24">
        <HostQuizSkeleton />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="bg-background-color min-h-screen flex items-center justify-center px-8 py-28 text-center">
        <div>
          <h2 className="font-logo-secondary font-bold text-4xl text-primary mb-4">
            Results not available
          </h2>
          <p className="text-[#504448] mb-8">
            This link is invalid or the host turned sharing off.
          </p>
          <Link
            to="/"
            className="bg-pink text-white px-8 py-4 rounded-xl font-bold hover:shadow-lg transition-all"
          >
            Go to QuizArena
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-background-color text-text-body pt-20">
      <ResultsView
        data={data}
        loadingPage={isPlaceholderData}
        onPageChange={setPage}
        subtitle={`Session hosted by ${data.hostedBy ?? "a QuizArena host"}.`}
        actions={
          <Link
            to="/auth/signup"
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-pink text-white text-sm font-semibold hover:opacity-90 transition-opacity"
          >
            Host your own quiz
          </Link>
        }
      />
    </div>
  );
}
