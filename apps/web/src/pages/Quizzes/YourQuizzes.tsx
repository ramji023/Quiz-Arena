import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  EllipsisVertical,
  Eye,
  Lectern,
  Pencil,
  Play,
  Plus,
  Share,
  Signature,
  Star,
  Trash2,
  Zap,
} from "lucide-react";
import MyQuizCard from "@repo/ui/components/ui/MyQuizCard";
import {
  useDeleteQuiz,
  useGetLatestQuiz,
  useGetMyQuizzes,
  useGetOverview,
  type AccountOverview,
  type MySort,
} from "../../queries/reactQueries";
import { api } from "../../utils/axiosInterceptor";
import QuizCardSkeleton from "../LoadingComponents/CardSkeleton";
import useShowLoader from "../../hooks/useShowLoader";
import ErrorPage from "../ErrorPages/ErrorPage";
import useErrorStore from "../../stores/errorStore";
import useSuccessStore from "../../stores/SuccessStore";
import { useAuthStore } from "../../stores/authStore";
import useListParams from "../../hooks/useListParams";
import useStartHosting from "../../hooks/useStartHosting";
import DifficultyTabs from "../../components/list/DifficultyTabs";
import SortSelect from "../../components/list/SortSelect";
import Pagination from "../../components/list/Pagination";
import ConfirmDialog from "../../components/ConfirmDialog";
import { compactNumber, copyText, timeAgo } from "../../utils/format";
import type { AllQuizzes } from "../../types/quizForm";

const MY_SORTS = ["newest", "popular", "rated"] as const;
const SORT_OPTIONS: { value: MySort; label: string }[] = [
  { value: "newest", label: "Newest" },
  { value: "popular", label: "Most Played" },
  { value: "rated", label: "Highest Rated" },
];
const PAGE_SIZE = 9;

export default function YourQuizzes() {
  const navigate = useNavigate();
  const setError = useErrorStore((s) => s.setError);
  const setMessage = useSuccessStore((s) => s.setMessage);
  const userId = useAuthStore((s) => s.id);
  const list = useListParams({ sorts: MY_SORTS });
  const { page, setPage } = list;
  const listTopRef = useRef<HTMLDivElement>(null);

  const overviewQuery = useShowLoader(useGetOverview(), 500);
  const latestQuery = useGetLatestQuiz();
  const quizzesQuery = useGetMyQuizzes({
    page,
    difficulty: list.difficulty,
    sort: list.sort,
    limit: PAGE_SIZE,
  });
  const deleteQuiz = useDeleteQuiz();
  const { startHosting, pendingId } = useStartHosting();
  const [toDelete, setToDelete] = useState<AllQuizzes | null>(null);

  // page beyond the last one (e.g. after deleting the last quiz on it)
  const totalPages = quizzesQuery.data?.meta.totalPages;
  useEffect(() => {
    if (totalPages && page > totalPages) setPage(totalPages);
  }, [totalPages, page, setPage]);

  // scroll the list back into view on page change
  const lastPage = useRef(page);
  useEffect(() => {
    if (lastPage.current === page) return;
    lastPage.current = page;
    listTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [page]);

  const goToDetails = (id: string) => navigate(`/home/quiz/${id}`);
  const goToEdit = (id: string) => navigate(`/home/edit-quiz/${id}`);
  const goToCreate = () => navigate("/home/create-quiz");

  // Public Profile quick action: copy the public link
  async function shareProfile() {
    if (!userId) return;
    const url = `${window.location.origin}/u/${userId}`;
    if (await copyText(url)) setMessage("Public profile link copied!");
  }

  // Quick Game quick action: host a random quiz of yours
  async function quickGame(total: number) {
    if (total === 0) return;
    try {
      const randomPage = Math.floor(Math.random() * total) + 1;
      const response = await api.get("/api/v1/quiz/mine", {
        params: { limit: 1, page: randomPage, sort: "newest" },
      });
      const quiz: AllQuizzes | undefined = response.data.data[0];
      if (quiz) await startHosting(quiz.id);
    } catch {
      setError("notification", "Server Error", "Couldn't start a quick game");
    }
  }

  function confirmDelete() {
    if (!toDelete) return;
    deleteQuiz.mutate(toDelete.id, {
      onSuccess: () => {
        setMessage(`"${toDelete.title}" was deleted`);
        setToDelete(null);
      },
      onError: () => {
        setError("notification", "Server Error", "Couldn't delete this quiz");
        setToDelete(null);
      },
    });
  }

  // fill the error page text (in an effect, not during render)
  const loadFailed = !!(overviewQuery.error || quizzesQuery.error);
  useEffect(() => {
    if (loadFailed) {
      setError(
        "page",
        "Server Error",
        "Something went wrong while processing your Quizzes",
      );
    }
  }, [loadFailed, setError]);

  // first load: skeleton
  if (overviewQuery.isLoading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 py-6">
        {[...Array(8)].map((_, i) => (
          <QuizCardSkeleton key={i} />
        ))}
      </div>
    );
  }
  // if there is something wrong while processing your quizzes
  if (loadFailed) {
    return <ErrorPage />;
  }

  const overview = overviewQuery.data;
  const quizzes = quizzesQuery.data;
  const isFiltered = list.difficulty !== "all";

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
    >
      <div className="text-text-body py-3">
        <SubSection onCreate={goToCreate} />
        {overview && overview.totalQuizzes === 0 ? (
          <div className="text-center py-10">
            <p className="text-2xl mb-6">You haven't created any Quiz yet.</p>
            <button
              type="button"
              onClick={goToCreate}
              className="bg-primary text-white px-6 py-3 rounded-xl font-bold hover:opacity-90 transition-opacity"
            >
              Create your first quiz
            </button>
          </div>
        ) : (
          <>
            <div className="mb-12">
              <AccountStatus
                latest={latestQuery.data ?? null}
                overview={overview}
                hosting={!!pendingId}
                onHost={startHosting}
                onEdit={goToEdit}
                onDetails={goToDetails}
                onDelete={setToDelete}
                onShareProfile={shareProfile}
                onQuickGame={() => quickGame(overview?.totalQuizzes ?? 0)}
              />
            </div>

            {/* filters */}
            <div
              ref={listTopRef}
              className="flex flex-col md:flex-row md:items-center justify-between mb-10 gap-4 scroll-mt-6"
            >
              <h3 className="text-2xl font-logo-secondary italic font-bold text-primary">
                All Your Quizzes
              </h3>
              <DifficultyTabs
                value={list.difficulty}
                onChange={list.setDifficulty}
              />
              <SortSelect
                value={list.sort}
                options={SORT_OPTIONS}
                onChange={list.setSort}
              />
            </div>

            {!quizzes ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                {[...Array(3)].map((_, i) => (
                  <QuizCardSkeleton key={i} />
                ))}
              </div>
            ) : quizzes.data.length === 0 ? (
              <div className="text-center py-12">
                <p className="text-xl text-primary font-bold mb-4">
                  {isFiltered
                    ? `You have no ${list.difficulty} quizzes yet.`
                    : "No quizzes here."}
                </p>
                {isFiltered && (
                  <button
                    type="button"
                    onClick={list.reset}
                    className="bg-primary text-white px-6 py-3 rounded-xl font-bold hover:opacity-90 transition-opacity"
                  >
                    Show all quizzes
                  </button>
                )}
              </div>
            ) : (
              <>
                <div
                  aria-busy={quizzesQuery.isPlaceholderData}
                  className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 transition-opacity ${
                    quizzesQuery.isPlaceholderData
                      ? "opacity-60 pointer-events-none"
                      : ""
                  }`}
                >
                  {quizzes.data.map((quiz) => (
                    <MyQuizCard
                      key={quiz.id}
                      quiz={quiz}
                      navigation={goToDetails}
                      onEdit={goToEdit}
                    />
                  ))}
                </div>
                <Pagination
                  meta={quizzes.meta}
                  onPageChange={setPage}
                  itemLabel="quizzes"
                  className="mt-10 rounded-xl"
                />
              </>
            )}
          </>
        )}
      </div>

      <ConfirmDialog
        open={!!toDelete}
        title="Delete this quiz?"
        message={`"${toDelete?.title ?? ""}" will be permanently deleted, along with the history and results of every session you hosted with it. This can't be undone.`}
        confirmLabel="Delete quiz"
        pending={deleteQuiz.isPending}
        onConfirm={confirmDelete}
        onCancel={() => !deleteQuiz.isPending && setToDelete(null)}
      />
    </motion.div>
  );
}

function SubSection({ onCreate }: { onCreate: () => void }) {
  return (
    <>
      <div className="py-5">
        <div className="flex justify-between items-end mb-16 relative">
          <div className="absolute -left-8 top-0 w-1 h-28 bg-pink"></div>
          <div>
            <h2 className="font-logo-secondary font-bold text-5xl text-primary mb-4 tracking-tight">
              My Quizzes
            </h2>
            <p className="max-w-md leading-relaxed ">
              Manage and edit your original creations. Keep your arena sharp and
              your players challenged.
            </p>
          </div>

          <button
            type="button"
            onClick={onCreate}
            className="bg-pink text-white px-8 py-4 rounded-3xl font-bold flex items-center gap-2 shadow-xl hover:translate-y-[-2px] transition-transform active:scale-95"
          >
            <span>
              <Plus />
            </span>{" "}
            Create New Quiz{" "}
          </button>
        </div>
      </div>
    </>
  );
}

// ⋮ menu on the hero card
function MoreMenu({
  onDetails,
  onDelete,
}: {
  onDetails: () => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // close on outside click / Escape
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) =>
      ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const item =
    "w-full flex items-center gap-3 px-4 py-3 text-sm font-semibold text-left hover:bg-[#f0eee5] transition-colors";
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        aria-label="More actions"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="p-3 bg-[#f0eee5] text-primary rounded-lg hover:bg-[#e4e3da] transition-colors"
      >
        <span>
          <EllipsisVertical />
        </span>
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 bottom-full mb-2 w-48 bg-white rounded-xl shadow-xl overflow-hidden z-20 border border-[#d3c2c8]/20"
        >
          <button
            type="button"
            role="menuitem"
            className={`${item} text-primary`}
            onClick={() => {
              setOpen(false);
              onDetails();
            }}
          >
            <Eye className="w-4 h-4" /> View details
          </button>
          <button
            type="button"
            role="menuitem"
            className={`${item} text-pink`}
            onClick={() => {
              setOpen(false);
              onDelete();
            }}
          >
            <Trash2 className="w-4 h-4" /> Delete quiz
          </button>
        </div>
      )}
    </div>
  );
}

function AccountStatus({
  latest,
  overview,
  hosting,
  onHost,
  onEdit,
  onDetails,
  onDelete,
  onShareProfile,
  onQuickGame,
}: {
  latest: AllQuizzes | null;
  overview: AccountOverview | undefined;
  hosting: boolean;
  onHost: (id: string) => void;
  onEdit: (id: string) => void;
  onDetails: (id: string) => void;
  onDelete: (quiz: AllQuizzes) => void;
  onShareProfile: () => void;
  onQuickGame: () => void;
}) {
  return (
    <>
      <div className="grid grid-cols-12 gap-8">
        <div className="col-span-12 lg:col-span-8 bg-white rounded-xl overflow-hidden group hover:scale[1.01] transition-transform duration-300">
          {latest ? (
            <div className="flex flex-col md:flex-row h-full">
              <div className="md:w-1/2 relative h-64 md:h-auto overflow-hidden">
                <img
                  src={latest.thumbnails}
                  alt={latest.title}
                  className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-primary/60 to-transparent"></div>
                <div className="absolute bottom-6 left-6 ">
                  <span className="bg-[#ffd9e4] text-[#8c0053] px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest">
                    Newest
                  </span>
                </div>
              </div>
              <div className="md:w-1/2 p-8 flex flex-col justify-between bg-[#f6f4eb]">
                <div>
                  <div className="flex justify-between items-start mb-4">
                    <span
                      className="text-[#504448] text-xs font-bold tracking-widest uppercase"
                      title={new Date(latest.updatedAt).toLocaleString()}
                    >
                      Updated {timeAgo(latest.updatedAt)}
                    </span>
                    <span>
                      <Star className="text-pink fill-pink " />
                    </span>
                  </div>
                  <h3 className="font-logo-secondary text-3xl font-bold text-primary mb-2 line-clamp-2">
                    {latest.title}
                  </h3>
                  <p className="text-[#504448] text-sm line-clamp-2 mb-6">
                    {latest.description}
                  </p>
                  <div className="grid grid-cols-2 gap-4 mb-8">
                    <div className="bg-[#f0eee5] p-3 rounded-lg">
                      <p className="text-[10px] uppercase font-bold text-[#504448] opacity-60">
                        Plays
                      </p>
                      <p className="text-lg font-bold text-primary">
                        {latest.playersCount.toLocaleString()}
                      </p>
                    </div>
                    <div className="bg-[#f0eee5] p-3 rounded-lg">
                      <p className="text-[10px] uppercase font-bold text-[#504448] opacity-60">
                        Questions
                      </p>
                      <p className="text-lg font-bold text-primary">
                        {latest._count.questions}
                      </p>
                    </div>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={hosting}
                    onClick={() => onHost(latest.id)}
                    className="flex-1 bg-primary text-white py-3 rounded-lg font-bold text-sm flex items-center justify-center gap-2 hover:opacity-90 transition-opacity disabled:opacity-60"
                  >
                    <span>
                      <Lectern />
                    </span>{" "}
                    {hosting ? "Loading..." : "Host Session"}
                  </button>
                  <button
                    type="button"
                    aria-label="Edit quiz"
                    onClick={() => onEdit(latest.id)}
                    className="p-3 bg-[#f0eee5] text-primary rounded-lg hover:bg-[#e4e3da] transition-colors"
                  >
                    <span>
                      <Pencil />
                    </span>
                  </button>
                  <MoreMenu
                    onDetails={() => onDetails(latest.id)}
                    onDelete={() => onDelete(latest)}
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="h-full min-h-64 bg-[#f6f4eb] animate-pulse" />
          )}
        </div>
        <div className="col-span-12 lg:col-span-4 flex flex-col gap-6">
          <div
            style={{
              background: "linear-gradient(135deg, #3b142a 0%, #b07993 100%)",
            }}
            className="p-8 rounded-xl text-white relative overflow-hidden"
          >
            <div className="relative z-10">
              <h4 className="font-bold text-sm uppercase tracking-widest opacity-80 mb-6">
                Account Overview
              </h4>
              <div className="space-y-4">
                <div className="flex justify-between items-center border-b border-white/10 pb-3">
                  <span className="text-white/70">Total Quizzes</span>
                  <span className="text-2xl font-bold font-logo-secondary">
                    {overview?.totalQuizzes ?? "–"}
                  </span>
                </div>
                <div className="flex justify-between items-center border-b border-white/10 pb-3">
                  <span className="text-white/70">Unique Players</span>
                  <span className="text-2xl font-bold font-logo-secondary">
                    {overview ? compactNumber(overview.uniquePlayers) : "–"}
                  </span>
                </div>
                <div
                  className="flex justify-between items-center "
                  title={
                    overview
                      ? `${overview.score} pts · quizzes created ×10 + sessions hosted (with players) ×5 · out of ${overview.totalUsers} creators`
                      : undefined
                  }
                >
                  <span className="text-white/70">Global Rank</span>
                  <span className="text-2xl font-bold font-logo-secondary">
                    {overview?.globalRank ? `#${overview.globalRank}` : "–"}
                  </span>
                </div>
              </div>
            </div>
            <span className="absolute -bottom-4 -right-4 text-9xl opacity-10">
              <Signature />
            </span>
          </div>
          <div className="bg-[#f0eee5] p-8 rounded-xl border-none flex-1">
            <div className="flex justify-between items-center mb-6">
              <h4 className="font-bold text-primary">Quick Actions</h4>
              <span className="text-[#504448] ">
                <Zap />{" "}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3">
              <button
                type="button"
                onClick={onShareProfile}
                className="flex items-center gap-4 p-4 bg-white rounded-lg hover:bg-white transition-all group"
              >
                <div className="w-10 h-10 rounded-full bg-[#e7e3ce] flex items-center justify-center text-primary">
                  <span>
                    <Share />
                  </span>
                </div>
                <div className="text-left">
                  <p className="font-bold text-sm text-primary">
                    Public Profile
                  </p>
                  <p className="text-[10px] text-[#504448]">
                    Share your library
                  </p>
                </div>
              </button>
              <button
                type="button"
                disabled={hosting}
                onClick={onQuickGame}
                className="flex items-center gap-4 p-4 bg-white rounded-lg hover:bg-white transition-all group disabled:opacity-60"
              >
                <div className="w-10 h-10 rounded-full bg-[#e7e3ce] flex items-center justify-center text-pink">
                  <span>
                    <Play />
                  </span>
                </div>
                <div className="text-left">
                  <p className="font-bold text-sm text-primary">Quick Game</p>
                  <p className="text-[10px] text-[#504448]">
                    {hosting ? "Loading a quiz..." : "Host Quick Game"}
                  </p>
                </div>
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
