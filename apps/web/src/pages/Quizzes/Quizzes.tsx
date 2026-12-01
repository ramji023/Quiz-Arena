import QuizCard from "@repo/ui/components/ui/QuizCard";
import { motion } from "motion/react";
import {
  useGetFeaturedArenas,
  useGetLibrary,
  useToggleSave,
  type LibrarySort,
} from "../../queries/reactQueries";
import { Link, useNavigate } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import useSocketStore from "../../stores/socketStore";
import useWebsocket from "../../hooks/useWebsocket";
import ReconnectBox from "../playerGame/ReconnectBox";
import useShowLoader from "../../hooks/useShowLoader";
import QuizCardSkeleton from "../LoadingComponents/CardSkeleton";
import useErrorStore from "../../stores/errorStore";
import useSuccessStore from "../../stores/SuccessStore";
import { MoveRight, X } from "lucide-react";
import ArenaCard, { ArenaCardPlaceholder } from "../../components/ArenaCard";
import useStartHosting from "../../hooks/useStartHosting";
import { api } from "../../utils/axiosInterceptor";
import useListParams from "../../hooks/useListParams";
import DifficultyTabs from "../../components/list/DifficultyTabs";
import SortSelect from "../../components/list/SortSelect";
import Pagination from "../../components/list/Pagination";
export default function Quizzes() {
  const navigate = useNavigate();
  // function to set the success message from useSuccessStore
  const setMessage = useSuccessStore((s) => s.setMessage);

  // <--- game logic if host refresh the game page or click to back button by mistake --------->
  // get the states from useSocketStore
  const isConnected = useSocketStore((s) => s.isConnected);
  const gameStatus = useSocketStore((s) => s.gameStatus);
  const [openReconnectBox, setOpenReconnectBox] = useState(false); // state to manage wheather reconnect box should open or not
  const [hasCheckedReconnect, setHasCheckedReconnect] = useState(false); // state to track the state of opening and closing of reconnect box
  const tik_tik = useSocketStore((s) => s.tik_tik);
  const [wsUrl, setWsUrl] = useState<string>(""); // state to manage the websocket url to connect to
  const { setShouldConnect } = useWebsocket(wsUrl); // custom hook for managing WebSocket connection status
  // effect to make setShouldConnect to true when websocket url is set
  useEffect(() => {
    if (wsUrl !== "") {
      setShouldConnect(true); // initiate websocket connection
    }
  }, [wsUrl, setShouldConnect]);

  // effect to navigate to /game when isConnected,websocket url,tik_tik and gameStatus are all valid
  useEffect(() => {
    if (isConnected && wsUrl && gameStatus && tik_tik) {
      // console.log(" Connected and have game data, navigating to /game");
      navigate("/game");
      setMessage("You have successfully start the game");
    }
  }, [isConnected, wsUrl, gameStatus, tik_tik, navigate]);

  // effect run on mount, decide if the player should see a reconnect box
  useEffect(() => {
    if (hasCheckedReconnect) {
      return; // if already checked then do nothing
    }

    // get the latest states  from useSocketStore
    const storeState = useSocketStore.getState();
    const { id, gameId, fullName, isConnected: storeIsConnected } = storeState;

    /*
     * if isConnected is false and gameStatus is valid
     * AND user is on PlayerJoin page
     * it means that the game has not ended and user might be clicked to back button by mistake on themeWrapper component
     * so open the reconnect box to ask user to reconnect to the game
     */
    if (
      !storeIsConnected &&
      (gameStatus === "waiting" ||
        gameStatus === "start" ||
        gameStatus === "ready") &&
      id &&
      gameId &&
      fullName
    ) {
      setOpenReconnectBox(true); // open reconnect box
    }

    /*
     * if gameStatus is end
     * AND user is on PlayerJoin page
     * it means that the game has ended and user click to back button on themeWrapper component
     * so reset all the states of useSocketStore
     */
    if (gameStatus === "end") {
      useSocketStore.getState().resetSession();
    }

    setHasCheckedReconnect(true); // mark the reconnect check to true
  }, []);

  // <----------------------    game logic   ------------------------------------------------>

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
    >
      <div className="text-text-body py-3">
        <SubSection />
        <FeaturedQuizzes />
        <QuizLibrary />
        {openReconnectBox && (
          <ReconnectBox
            closeBox={() => setOpenReconnectBox(false)}
            setwsURl={(url: string) => setWsUrl(url)}
          />
        )}
      </div>
    </motion.div>
  );
}

const SORT_OPTIONS: { value: LibrarySort; label: string }[] = [
  { value: "popular", label: "Most Played" },
  { value: "newest", label: "Newest" },
  { value: "rated", label: "Highest Rated" },
];
const LIBRARY_SORTS = ["popular", "newest", "rated"] as const;
const PAGE_SIZE = 12;

// "The Quizzes Library": difficulty tabs, sort, bookmark, pagination (state lives in the URL)
function QuizLibrary() {
  const navigate = useNavigate();
  const setError = useErrorStore((s) => s.setError);
  const headerRef = useRef<HTMLDivElement>(null);
  const list = useListParams({ sorts: LIBRARY_SORTS });
  const rawQuery = useGetLibrary({
    page: list.page,
    difficulty: list.difficulty,
    sort: list.sort,
    q: list.q || undefined,
    limit: PAGE_SIZE,
  });
  const { data, isLoading, error, isPlaceholderData, refetch } = useShowLoader(
    rawQuery,
    500,
  );
  const toggleSave = useToggleSave();
  const { page, setPage } = list;

  // page number beyond the last page (e.g. hand-edited URL) -> go to last page
  const totalPages = data?.meta.totalPages;
  useEffect(() => {
    if (totalPages && page > totalPages) setPage(totalPages);
  }, [totalPages, page, setPage]);

  // bring the library header back into view when the page changes
  const lastPage = useRef(page);
  useEffect(() => {
    if (lastPage.current === page) return;
    lastPage.current = page;
    headerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [page]);

  // handle navigation when user click to button see details
  function navigation(id: string) {
    navigate(`/home/quiz/${id}`);
  }

  // bookmark / un-bookmark (optimistic, rolled back on error)
  function handleToggleSave(quizId: string, save: boolean) {
    toggleSave.mutate(
      { quizId, save },
      {
        onError: () =>
          setError(
            "notification",
            "Server Error",
            save ? "Couldn't save this quiz" : "Couldn't remove this quiz",
          ),
      },
    );
  }

  const isFiltered = list.difficulty !== "all" || !!list.q;

  return (
    <>
      <div
        ref={headerRef}
        className="flex flex-col md:flex-row md:items-center justify-between mb-10 gap-4 scroll-mt-6"
      >
        <h3 className="text-2xl font-logo-secondary italic font-bold text-primary">
          The Quizzes Library
        </h3>
        <DifficultyTabs value={list.difficulty} onChange={list.setDifficulty} />
        <SortSelect
          value={list.sort}
          options={SORT_OPTIONS}
          onChange={list.setSort}
        />
      </div>

      {list.q && (
        <div className="flex items-center gap-2 -mt-6 mb-8 text-sm text-[#504448]">
          <span>
            Results for{" "}
            <span className="font-bold text-primary">"{list.q}"</span>
          </span>
          <button
            type="button"
            onClick={() => list.setQuery("")}
            aria-label="Clear search"
            className="flex items-center gap-1 px-3 py-1 rounded-full bg-[#f0eee5] text-primary font-bold hover:bg-[#e4e3da] transition-colors"
          >
            <X className="w-3.5 h-3.5" /> Clear
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {[...Array(6)].map((_, i) => (
            <QuizCardSkeleton key={i} />
          ))}
        </div>
      ) : error && !data ? (
        <div className="text-center py-16">
          <p className="text-xl text-primary font-bold mb-2">
            Couldn't load the quiz library
          </p>
          <p className="text-[#504448] mb-6">
            Something went wrong on our side.
          </p>
          <button
            type="button"
            onClick={() => refetch()}
            className="bg-primary text-white px-6 py-3 rounded-xl font-bold hover:opacity-90 transition-opacity"
          >
            Try again
          </button>
        </div>
      ) : data && data.data.length === 0 ? (
        <div className="text-center py-16">
          <p className="text-2xl text-primary font-logo-secondary font-bold mb-2">
            {isFiltered ? "No quizzes match your filters" : "No quizzes yet"}
          </p>
          <p className="text-[#504448] mb-6">
            {isFiltered
              ? "Try a different difficulty or search term."
              : "Be the first to create one!"}
          </p>
          {isFiltered && (
            <button
              type="button"
              onClick={list.reset}
              className="bg-primary text-white px-6 py-3 rounded-xl font-bold hover:opacity-90 transition-opacity"
            >
              Clear filters
            </button>
          )}
        </div>
      ) : data ? (
        <>
          <div
            aria-busy={isPlaceholderData}
            className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 transition-opacity ${
              isPlaceholderData ? "opacity-60 pointer-events-none" : ""
            }`}
          >
            {data.data.map((quiz) => (
              <QuizCard
                key={quiz.id}
                quiz={quiz}
                navigation={navigation}
                onToggleSave={handleToggleSave}
              />
            ))}
          </div>
          <Pagination
            meta={data.meta}
            onPageChange={setPage}
            itemLabel="quizzes"
            className="mt-10 rounded-xl"
          />
        </>
      ) : null}
    </>
  );
}

function SubSection() {
  const navigate = useNavigate();
  const setError = useErrorStore((s) => s.setError);
  const { startHosting, pendingId } = useStartHosting();
  const [picking, setPicking] = useState(false);

  // Start Quick Play: random quiz (this week's arenas first) -> theme selection
  async function quickPlay() {
    if (picking || pendingId) return;
    setPicking(true);
    try {
      const response = await api.get("/api/v1/quiz/quick-play");
      await startHosting(response.data.data.quizId);
    } catch {
      setError(
        "notification",
        "Quick Play",
        "No quizzes are available to play yet. Create one first!",
      );
    } finally {
      setPicking(false);
    }
  }

  return (
    <>
      <div className="mb-16 grid grid-col-1 lg:grid-cols-2 gap-8 items-center">
        <div className="lg:col-span-7">
          <h1 className="font-logo-secondary leading-tight text-primary mb-4">
            Ready to Host the{" "}
            <span className="italic font-light">Intellectual</span> Arena?
          </h1>
          <h1 className="max-w-xl mb-8 leading-relaxed">
            Create and manage quizzes that challenge every mind. From quantum
            physics to renaissance art, craft your niche and watch players climb
            the leagues.
          </h1>
          <div className="flex flex-wrap gap-4">
            <button
              type="button"
              onClick={quickPlay}
              disabled={picking || !!pendingId}
              className="bg-pink text-white px-8 py-4 rounded-xl font-bold text-lg hover:shadow-lg transition-all active:scale-95 disabled:opacity-70"
            >
              {picking || pendingId ? "Picking a quiz..." : "Start Quick Play"}
            </button>
            <button
              type="button"
              onClick={() => navigate("/home/leagues")}
              className="bg-primary text-[#e7e3ce] px-8 py-4 rounded-xl font-bold text-lg hover:opacity-90 transition-all active:scale-95"
            >
              View Leagues
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

function FeaturedQuizzes() {
  const { data, isLoading, error } = useGetFeaturedArenas();
  return (
    <>
      <section className="mt-10 mb-16">
        <div className="flex items-center justify-between mb-8">
          <h3 className="text-2xl font-logo-secondary italic font-bold text-primary">
            Featured Arenas
          </h3>
          <Link
            to="/home/arenas"
            className="text-sm font-bold text-text-body-variant hover:text-pink transition-colors flex items-center gap-1"
          >
            View All{" "}
            <span>
              <MoveRight />
            </span>
          </Link>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {isLoading ? (
            [0, 1, 2].map((i) => <ArenaCardPlaceholder key={i} />)
          ) : error ? (
            <div className="lg:col-span-3">
              <ArenaCardPlaceholder message="Couldn't load this week's arenas. Please refresh." />
            </div>
          ) : !data || data.length === 0 ? (
            <div className="lg:col-span-3">
              <ArenaCardPlaceholder message="This week's arenas are being prepared. Check back soon!" />
            </div>
          ) : (
            data.map((arena, index) => (
              <ArenaCard
                key={arena.id}
                arena={arena}
                variant={index % 2 === 1 ? "light" : "pink"}
              />
            ))
          )}
        </div>
      </section>
    </>
  );
}
