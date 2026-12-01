import { motion } from "motion/react";
import { useEffect, useRef } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import QuizCard from "@repo/ui/components/ui/QuizCard";
import {
  useGetPublicProfile,
  useGetPublicProfileQuizzes,
  type LibrarySort,
} from "../../queries/reactQueries";
import useListParams from "../../hooks/useListParams";
import DifficultyTabs from "../../components/list/DifficultyTabs";
import SortSelect from "../../components/list/SortSelect";
import Pagination from "../../components/list/Pagination";
import QuizCardSkeleton from "../LoadingComponents/CardSkeleton";

const SORTS = ["popular", "newest", "rated"] as const;
const SORT_OPTIONS: { value: LibrarySort; label: string }[] = [
  { value: "popular", label: "Most Played" },
  { value: "newest", label: "Newest" },
  { value: "rated", label: "Highest Rated" },
];
const PAGE_SIZE = 9;

// /u/:userId — a creator's public library, viewable without logging in
export default function PublicProfile() {
  const { userId } = useParams();
  const navigate = useNavigate();
  const list = useListParams({ sorts: SORTS });
  const { page, setPage } = list;
  const listTopRef = useRef<HTMLDivElement>(null);

  const profile = useGetPublicProfile(userId);
  const quizzes = useGetPublicProfileQuizzes(userId, {
    page,
    difficulty: list.difficulty,
    sort: list.sort,
    limit: PAGE_SIZE,
  });

  const totalPages = quizzes.data?.meta.totalPages;
  useEffect(() => {
    if (totalPages && page > totalPages) setPage(totalPages);
  }, [totalPages, page, setPage]);

  const lastPage = useRef(page);
  useEffect(() => {
    if (lastPage.current === page) return;
    lastPage.current = page;
    listTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [page]);

  // tab title shows whose profile this is (restored when leaving)
  useEffect(() => {
    if (!profile.data) return;
    const previous = document.title;
    document.title = `${profile.data.username} · QuizArena`;
    return () => {
      document.title = previous;
    };
  }, [profile.data]);

  // quiz details need an account; the protected route sends guests to login
  const openQuiz = (id: string) => navigate(`/home/quiz/${id}`);

  if (profile.isLoading) {
    return (
      <div className="bg-background-color min-h-screen px-8 py-28">
        <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {[...Array(3)].map((_, i) => (
            <QuizCardSkeleton key={i} />
          ))}
        </div>
      </div>
    );
  }

  if (profile.error || !profile.data) {
    return (
      <div className="bg-background-color min-h-screen flex items-center justify-center px-8 py-28 text-center">
        <div>
          <h2 className="font-logo-secondary font-bold text-4xl text-primary mb-4">
            Profile not found
          </h2>
          <p className="text-[#504448] mb-8">
            This creator doesn't exist or the link is broken.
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

  const p = profile.data;
  const joined = new Date(p.joinedAt).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
  });

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className="bg-background-color text-text-body min-h-screen px-8 pt-28 pb-20"
    >
      <div className="max-w-6xl mx-auto">
        {/* header */}
        <div className="py-5">
          <div className="mb-12 relative pl-8">
            <div className="absolute left-0 top-0 w-1 h-28 bg-pink"></div>
            <div className="flex items-center gap-4 mb-4">
              <div className="w-14 h-14 rounded-full bg-primary text-white flex items-center justify-center text-2xl font-bold font-logo-secondary">
                {p.username.charAt(0).toUpperCase()}
              </div>
              <h2 className="font-logo-secondary font-bold text-5xl text-primary tracking-tight">
                {p.username}
              </h2>
            </div>
            <p className="max-w-md leading-relaxed">
              Quiz creator on QuizArena since {joined}. Pick a quiz and host it
              for your own players.
            </p>
          </div>
        </div>

        {/* stats (same style as the History metrics) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
          <div className="bg-white p-6 rounded-xl shadow-sm">
            <p className="text-sm font-bold text-[#504448] uppercase tracking-wider mb-1">
              Quizzes Created
            </p>
            <p className="text-3xl font-headline font-bold text-primary">
              {p.totalQuizzes}
            </p>
          </div>
          <div className="bg-white p-6 rounded-xl shadow-sm">
            <p className="text-sm font-bold text-[#504448] uppercase tracking-wider mb-1">
              Sessions Hosted
            </p>
            <p className="text-3xl font-headline font-bold text-primary">
              {p.sessionsHosted}
            </p>
          </div>
          <div className="bg-primary p-6 rounded-xl shadow-lg">
            <p className="text-sm font-bold text-[#e7e3ce] uppercase tracking-wider mb-1">
              Global Rank
            </p>
            <p className="text-3xl font-headline font-bold text-white">
              {p.globalRank ? `#${p.globalRank}` : "–"}
              <span className="text-sm font-normal text-[#e7e3ce] ml-2">
                of {p.totalUsers}
              </span>
            </p>
          </div>
        </div>

        {/* library */}
        <div
          ref={listTopRef}
          className="flex flex-col md:flex-row md:items-center justify-between mb-10 gap-4 scroll-mt-28"
        >
          <h3 className="text-2xl font-logo-secondary italic font-bold text-primary">
            {p.username}'s Library
          </h3>
          <DifficultyTabs value={list.difficulty} onChange={list.setDifficulty} />
          <SortSelect
            value={list.sort}
            options={SORT_OPTIONS}
            onChange={list.setSort}
          />
        </div>

        {!quizzes.data ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {[...Array(3)].map((_, i) => (
              <QuizCardSkeleton key={i} />
            ))}
          </div>
        ) : quizzes.data.data.length === 0 ? (
          <p className="text-center text-xl text-primary font-bold py-12">
            {list.difficulty === "all"
              ? `${p.username} hasn't published any quizzes yet.`
              : `No ${list.difficulty} quizzes here.`}
          </p>
        ) : (
          <>
            <div
              className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 transition-opacity ${
                quizzes.isPlaceholderData ? "opacity-60 pointer-events-none" : ""
              }`}
            >
              {quizzes.data.data.map((quiz) => (
                <QuizCard key={quiz.id} quiz={quiz} navigation={openQuiz} />
              ))}
            </div>
            <Pagination
              meta={quizzes.data.meta}
              onPageChange={setPage}
              itemLabel="quizzes"
              className="mt-10 rounded-xl"
            />
          </>
        )}
      </div>
    </motion.div>
  );
}
