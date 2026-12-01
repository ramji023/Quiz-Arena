import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryKey,
} from "@tanstack/react-query";
import { api } from "../utils/axiosInterceptor";
import {
  AllQuizzes,
  HostQuiz,
  HostQuizzes,
  Quiz,
  QuizFormState,
} from "../types/quizForm";
import type {
  DateRange,
  DifficultyFilter,
  Paginated,
} from "../types/pagination";

// react query to get all the quizzes
export const useGetAllQuiz = () => {
  return useQuery<AllQuizzes[]>({
    queryKey: ["Quizzes"],
    queryFn: async () => {
      const response = await api.get("/api/v1/quiz/getAllQuiz");
      return response.data.data;
    },
    staleTime: 1000 * 60 * 5,
    refetchOnMount: false,
  });
};

// react query to get a complete quiz data
export const useGetQuiz = (id: string | undefined) => {
  return useQuery<Quiz>({
    queryKey: [id, "quiz"],
    queryFn: async () => {
      const response = await api.get(`/api/v1/quiz/getQuiz/${id}`);
      return response.data.data;
    },
    staleTime: 1000 * 60 * 5,
    refetchOnMount: false,
    enabled: !!id,
  });
};

// react query to get all hosted quizzes
export const useGetAllHostedQuiz = () => {
  return useQuery<HostQuizzes[]>({
    queryKey: ["host-quiz"],
    queryFn: async () => {
      const response = await api.get(`/api/v1/quiz/getAllHostedQuizzes`);
      return await response.data.data;
    },
    staleTime: 1000 * 60 * 5,
    refetchOnMount: false,
  });
};

// results of one hosted session (leaderboard paginated server-side)
export const useGetHostQuiz = (quizId: string | undefined, page = 1) => {
  return useQuery<HostQuiz>({
    queryKey: ["host-quiz", "results", quizId, page],
    queryFn: async () => {
      const response = await api.get(`/api/v1/quiz/getHostQuiz/${quizId}`, {
        params: { page },
      });
      return response.data.data;
    },
    staleTime: 1000 * 60,
    placeholderData: keepPreviousData,
    enabled: !!quizId,
  });
};

// shared (public) results by token — no login needed
export const useGetSharedResults = (token: string | undefined, page = 1) => {
  return useQuery<HostQuiz>({
    queryKey: ["shared-results", token, page],
    queryFn: async () => {
      const response = await api.get(`/api/v1/public/results/${token}`, {
        params: { page },
      });
      return response.data.data;
    },
    staleTime: 1000 * 60,
    placeholderData: keepPreviousData,
    enabled: !!token,
    retry: false,
  });
};

// create (or reuse) the public share token of a session
export const useShareSession = (sessionId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const response = await api.post(`/api/v1/quiz/hosted/${sessionId}/share`);
      return response.data.data.shareToken as string;
    },
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: ["host-quiz", "results", sessionId],
      }),
  });
};

// turn the public share link off
export const useUnshareSession = (sessionId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      await api.delete(`/api/v1/quiz/hosted/${sessionId}/share`);
    },
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: ["host-quiz", "results", sessionId],
      }),
  });
};

// react query to get all saved quizzes
export const useGetSavedQuizzes = () => {
  return useQuery<AllQuizzes[]>({
    queryKey: ["savedQuizzes"],
    queryFn: async () => {
      const response = await api.get(`/api/v1/quiz/getAllSavedQuizzes`);
      return response.data.data;
    },
    staleTime: 1000 * 60 * 5,
    refetchOnMount: false,
  });
};

// react query to get all your quizzes
export const useGetAllYourQuizzes = () => {
  return useQuery<AllQuizzes[]>({
    queryKey: ["myQuizzes"],
    queryFn: async () => {
      const response = await api.get(`/api/v1/quiz/getAllYourQuizzes`);
      return response.data.data;
    },
    staleTime: 1000 * 60 * 5,
    refetchOnMount: false,
  });
};

// <--------------------------- quiz library (home) --------------------------->

export type LibrarySort = "popular" | "newest" | "rated";
export interface LibraryParams {
  page: number;
  difficulty: DifficultyFilter;
  sort: LibrarySort;
  q?: string;
  limit?: number;
}

// paginated + filtered quiz library
export const useGetLibrary = (params: LibraryParams) => {
  return useQuery<Paginated<AllQuizzes>>({
    queryKey: ["library", params],
    queryFn: async () => {
      const response = await api.get("/api/v1/quiz/library", { params });
      return { data: response.data.data, meta: response.data.meta };
    },
    staleTime: 1000 * 60,
    placeholderData: keepPreviousData, // keep old page visible while next one loads
  });
};

// flip isSaved for one quiz inside any cached list / quiz detail
function patchSavedInCache(
  old: unknown,
  quizId: string,
  isSaved: boolean,
): unknown {
  if (!old || typeof old !== "object") return old;
  if (Array.isArray(old)) {
    return old.map((q) => (q?.id === quizId ? { ...q, isSaved } : q));
  }
  const obj = old as { id?: string; data?: unknown };
  if (Array.isArray(obj.data)) {
    return { ...obj, data: patchSavedInCache(obj.data, quizId, isSaved) };
  }
  if (obj.id === quizId) return { ...obj, isSaved };
  return old;
}

// bookmark / un-bookmark with optimistic update
export const useToggleSave = () => {
  const queryClient = useQueryClient();
  const affected = (key: QueryKey) =>
    ["library", "myQuizzes", "savedQuizzes"].includes(key[0] as string) ||
    key[1] === "quiz";

  return useMutation({
    mutationFn: async ({ quizId, save }: { quizId: string; save: boolean }) => {
      const url = `/api/v1/quiz/${quizId}/save`;
      if (save) await api.post(url);
      else await api.delete(url);
    },
    onMutate: async ({ quizId, save }) => {
      const predicate = (q: { queryKey: QueryKey }) => affected(q.queryKey);
      await queryClient.cancelQueries({ predicate });
      const snapshot = queryClient.getQueriesData({ predicate });
      queryClient.setQueriesData({ predicate }, (old: unknown) =>
        patchSavedInCache(old, quizId, save),
      );
      return { snapshot };
    },
    onError: (_err, _vars, context) => {
      // roll back
      context?.snapshot.forEach(([key, data]) =>
        queryClient.setQueryData(key, data),
      );
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["savedQuizzes"] });
    },
  });
};

// rate a quiz 1..5
export const useRateQuiz = (quizId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (value: number) => {
      const response = await api.put(`/api/v1/quiz/${quizId}/rating`, {
        value,
      });
      return response.data.data as {
        ratingAvg: number;
        ratingCount: number;
        myRating: number;
      };
    },
    onSuccess: (result) => {
      queryClient.setQueryData<Quiz>([quizId, "quiz"], (old) =>
        old ? { ...old, ...result } : old,
      );
      // library order / card stars may change
      queryClient.invalidateQueries({ queryKey: ["library"] });
    },
  });
};

// <--------------------------- your quizzes --------------------------->

export type MySort = "newest" | "popular" | "rated";
export interface MyQuizzesParams {
  page: number;
  difficulty: DifficultyFilter;
  sort: MySort;
  limit?: number;
}

// paginated + filtered quizzes created by the user
export const useGetMyQuizzes = (params: MyQuizzesParams) => {
  return useQuery<Paginated<AllQuizzes>>({
    queryKey: ["myQuizzes", params],
    queryFn: async () => {
      const response = await api.get("/api/v1/quiz/mine", { params });
      return { data: response.data.data, meta: response.data.meta };
    },
    staleTime: 1000 * 60,
    placeholderData: keepPreviousData,
  });
};

// user's newest quiz (hero card on Your Quizzes)
export const useGetLatestQuiz = () => {
  return useQuery<AllQuizzes | null>({
    queryKey: ["myQuizzes", "latest"],
    queryFn: async () => {
      const response = await api.get("/api/v1/quiz/mine/latest");
      return response.data.data;
    },
    staleTime: 1000 * 60,
  });
};

export interface AccountOverview {
  totalQuizzes: number;
  totalHosted: number;
  uniquePlayers: number;
  score: number;
  globalRank: number | null;
  totalUsers: number;
}

// Account Overview card
export const useGetOverview = () => {
  return useQuery<AccountOverview>({
    queryKey: ["overview"],
    queryFn: async () => {
      const response = await api.get("/api/v1/user/overview");
      return response.data.data;
    },
    staleTime: 1000 * 60,
  });
};

// refresh every list that shows this user's quizzes
function invalidateQuizLists(
  queryClient: ReturnType<typeof useQueryClient>,
  quizId?: string,
) {
  for (const key of ["myQuizzes", "library", "savedQuizzes", "overview", "Quizzes"]) {
    queryClient.invalidateQueries({ queryKey: [key] });
  }
  if (quizId) queryClient.invalidateQueries({ queryKey: [quizId, "quiz"] });
}

// edit a quiz (owner only)
export const useUpdateQuiz = (quizId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: QuizFormState) => {
      const response = await api.put(`/api/v1/quiz/${quizId}`, data);
      return response.data as { quizId: string; message: string };
    },
    onSuccess: () => invalidateQuizLists(queryClient, quizId),
  });
};

// delete a quiz (owner only)
export const useDeleteQuiz = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (quizId: string) => {
      await api.delete(`/api/v1/quiz/${quizId}`);
      return quizId;
    },
    onSuccess: (quizId) => {
      queryClient.removeQueries({ queryKey: [quizId, "quiz"] });
      invalidateQuizLists(queryClient);
      queryClient.invalidateQueries({ queryKey: ["host-quiz"] });
    },
  });
};

// <--------------------------- public profile --------------------------->

export interface PublicProfile {
  id: string;
  username: string;
  joinedAt: string;
  totalQuizzes: number;
  sessionsHosted: number;
  globalRank: number | null;
  totalUsers: number;
}

export const useGetPublicProfile = (userId: string | undefined) => {
  return useQuery<PublicProfile>({
    queryKey: ["publicProfile", userId],
    queryFn: async () => {
      const response = await api.get(`/api/v1/public/users/${userId}`);
      return response.data.data;
    },
    enabled: !!userId,
    staleTime: 1000 * 60,
    retry: false,
  });
};

export const useGetPublicProfileQuizzes = (
  userId: string | undefined,
  params: LibraryParams,
) => {
  return useQuery<Paginated<AllQuizzes>>({
    queryKey: ["publicProfile", userId, "quizzes", params],
    queryFn: async () => {
      const response = await api.get(
        `/api/v1/public/users/${userId}/quizzes`,
        { params },
      );
      return { data: response.data.data, meta: response.data.meta };
    },
    enabled: !!userId,
    staleTime: 1000 * 60,
    placeholderData: keepPreviousData,
  });
};

// load the full quiz (questions) and send the host to theme selection
export const useHostQuiz = () => {
  const queryClient = useQueryClient();
  return async (quizId: string) => {
    return queryClient.fetchQuery<Quiz>({
      queryKey: [quizId, "quiz"],
      queryFn: async () => {
        const response = await api.get(`/api/v1/quiz/getQuiz/${quizId}`);
        return response.data.data;
      },
      staleTime: 1000 * 60 * 5,
    });
  };
};

// <--------------------------- hosting history --------------------------->

export interface HistoryParams {
  page: number;
  range?: DateRange;
  from?: string;
  to?: string;
  limit?: number;
}

export interface HostedSession {
  id: string;
  start_date: string;
  status: "live" | "ended";
  quiz: {
    id: string;
    title: string;
    thumbnails: string | null;
    difficulty: "easy" | "medium" | "hard";
    totalQuestions: number;
  };
  playersCount: number;
  avgAccuracy: number | null;
}

export interface HostingMetrics {
  totalSessions: number;
  totalPlayers: number;
  avgAccuracy: number | null;
  liveNow: number;
}

// paginated + date-filtered hosted sessions
export const useGetHostedSessions = (params: HistoryParams) => {
  return useQuery<Paginated<HostedSession>>({
    queryKey: ["host-quiz", "sessions", params],
    queryFn: async () => {
      const response = await api.get("/api/v1/quiz/hosted", { params });
      return { data: response.data.data, meta: response.data.meta };
    },
    staleTime: 1000 * 30,
    placeholderData: keepPreviousData,
  });
};

// cards above the history table (same date filter)
export const useGetHostingMetrics = (
  params: Omit<HistoryParams, "page" | "limit">,
) => {
  return useQuery<HostingMetrics>({
    queryKey: ["host-quiz", "metrics", params],
    queryFn: async () => {
      const response = await api.get("/api/v1/quiz/hosted/metrics", { params });
      return response.data.data;
    },
    staleTime: 1000 * 30,
    placeholderData: keepPreviousData,
  });
};

// <--------------------------- featured arenas --------------------------->

export interface ArenaQuizSummary {
  id: string;
  difficulty: "easy" | "medium" | "hard";
  questions: number;
  players: number;
}

export interface Arena {
  id: string;
  title: string;
  description: string;
  thumbnail: string | null;
  weekKey: string; // e.g. "2026-W49"
  isCurrent: boolean;
  totalPlayers: number;
  quizzes: ArenaQuizSummary[];
}

// this week's arenas (home page)
export const useGetFeaturedArenas = () => {
  return useQuery<Arena[]>({
    queryKey: ["arenas", "featured"],
    queryFn: async () => {
      const response = await api.get("/api/v1/arena/featured");
      return response.data.data;
    },
    staleTime: 1000 * 60 * 10,
  });
};

// every arena, newest week first (View All page)
export const useGetAllArenas = (page: number, limit = 9) => {
  return useQuery<Paginated<Arena>>({
    queryKey: ["arenas", "all", page, limit],
    queryFn: async () => {
      const response = await api.get("/api/v1/arena", {
        params: { page, limit },
      });
      return { data: response.data.data, meta: response.data.meta };
    },
    staleTime: 1000 * 60 * 10,
    placeholderData: keepPreviousData,
  });
};

// <--------------------------- leagues --------------------------->

export type LeagueId = "bronze" | "silver" | "gold" | "platinum" | "diamond";

export interface LeagueOverview {
  me: {
    league: LeagueId;
    leagueName: string;
    min: number;
    max: number | null;
    nextLeague: LeagueId | null;
    nextLeagueName: string | null;
    pointsToNext: number;
    progress: number; // 0..100 inside the current league
    score: number;
    quizzesCreated: number;
    sessionsHosted: number;
    globalRank: number | null;
    totalUsers: number;
    leagueRank: number | null;
    leagueSize: number;
  };
  tiers: {
    id: LeagueId;
    name: string;
    min: number;
    max: number | null;
    members: number;
  }[];
}

export interface LeagueMember {
  id: string;
  username: string;
  rank: number; // global rank
  score: number;
  quizzesCreated: number;
  sessionsHosted: number;
  isMe: boolean;
}

export const useGetLeagues = () => {
  return useQuery<LeagueOverview>({
    queryKey: ["leagues"],
    queryFn: async () => {
      const response = await api.get("/api/v1/league");
      return response.data.data;
    },
    staleTime: 1000 * 60,
  });
};

export const useGetLeagueLeaderboard = (
  league: LeagueId | undefined,
  page: number,
) => {
  return useQuery<Paginated<LeagueMember> & { league: LeagueId }>({
    queryKey: ["leagues", "leaderboard", league ?? "mine", page],
    queryFn: async () => {
      const response = await api.get("/api/v1/league/leaderboard", {
        params: { page, limit: 10, ...(league && { league }) },
      });
      return {
        data: response.data.data,
        meta: response.data.meta,
        league: response.data.league,
      };
    },
    staleTime: 1000 * 60,
    placeholderData: keepPreviousData,
  });
};

// <--------------------------- navbar search --------------------------->

export interface SearchResults {
  quizzes: {
    id: string;
    title: string;
    difficulty: "easy" | "medium" | "hard";
    thumbnails: string | null;
    questions: number;
  }[];
  arenas: {
    id: string;
    title: string;
    thumbnail: string | null;
    weekKey: string;
    quizzes: { id: string; difficulty: "easy" | "medium" | "hard" }[];
  }[];
}

export const useSearch = (q: string) => {
  return useQuery<SearchResults>({
    queryKey: ["search", q],
    queryFn: async ({ signal }) => {
      const response = await api.get("/api/v1/quiz/search", {
        params: { q, limit: 5 },
        signal, // cancel when the user keeps typing
      });
      return response.data.data;
    },
    enabled: q.trim().length >= 2,
    staleTime: 1000 * 30,
    placeholderData: keepPreviousData,
  });
};

// <--------------------------- notifications --------------------------->

export interface AppNotification {
  id: string;
  type: "ARENA_DROP" | "LEAGUE_CHANGE" | "QUIZ_HOSTED" | "QUIZ_SAVED" | "SESSION_RESULTS";
  title: string;
  body: string;
  link: string | null;
  read: boolean;
  createdAt: string;
}

// unread count for the bell dot: polled every minute and on window focus
export const useUnreadCount = () => {
  return useQuery<number>({
    queryKey: ["notifications", "unread"],
    queryFn: async () => {
      const response = await api.get("/api/v1/notifications/unread-count");
      return response.data.data.count;
    },
    refetchInterval: 60 * 1000,
    refetchOnWindowFocus: true,
    staleTime: 30 * 1000,
  });
};

// notification list, "Load more" with a cursor (only fetched while the panel is open)
export const useNotifications = (enabled: boolean) => {
  return useInfiniteQuery<{
    data: AppNotification[];
    nextCursor: string | null;
  }>({
    queryKey: ["notifications", "list"],
    queryFn: async ({ pageParam }) => {
      const response = await api.get("/api/v1/notifications", {
        params: { limit: 10, ...(pageParam ? { cursor: pageParam } : {}) },
      });
      return { data: response.data.data, nextCursor: response.data.nextCursor };
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    enabled,
    staleTime: 15 * 1000,
  });
};

export const useMarkNotificationRead = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await api.patch(`/api/v1/notifications/${id}/read`);
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });
};

export const useMarkAllNotificationsRead = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      await api.patch("/api/v1/notifications/read-all");
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });
};
