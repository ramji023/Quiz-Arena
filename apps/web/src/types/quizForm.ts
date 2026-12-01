export interface QuizFormState {
  title: string;
  description: string;
  difficulty: "easy" | "medium" | "hard";
  quiz: {
    question: string;
    options: {
      text: string;
      isCorrect: boolean;
    }[];
    points: number;
  }[];
}

// quiz card data returned by library / saved / your-quizzes endpoints
export interface AllQuizzes {
  id: string;
  title: string;
  description: string;
  difficulty: "easy" | "medium" | "hard";
  thumbnails: string;
  createdAt: string;
  updatedAt: string;
  ratingAvg: number;
  ratingCount: number;
  playersCount: number;
  isSaved: boolean;
  _count: {
    questions: number;
  };
}

export interface Quiz {
  id: string;
  title: string;
  description: string;
  difficulty: string;
  thumbnails?: string;
  ratingAvg: number;
  ratingCount: number;
  myRating: number | null;
  isSaved: boolean;
  isOwner: boolean;
  createdBy: {
    username: string;
  };
  questions: {
    question: string;
    points: number;
    options: {
      text: string;
      isCorrect: boolean;
    }[];
  }[];
}

export interface HostQuizzes {
  id: string;
  start_date: string;
  quiz_id: {
    id: string;
    title: string;
    thumbnails: string;
    difficulty: string;
    _count: {
      questions: number;
    };
  };
  _count: {
    players: number;
  };
}

export interface HostQuizPlayer {
  rank: number;
  fullName: string;
  score: number;
  percentage: number;
  correctAnswers: number | null; // null for sessions played before tracking
  answeredCount: number | null;
}

// results of one hosted session (leaderboard is one page of players)
export interface HostQuiz {
  id: string;
  quizid: string;
  title: string;
  description: string;
  thumbnails: string;
  difficulty: string;
  start_date: string;
  status: "live" | "ended";
  totalQuizPoints: number;
  totalQuestions: number;
  answersTracked: boolean;
  players: HostQuizPlayer[];
  playersMeta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  stats: {
    totalPlayers: number;
    averageScore: number;
    averagePercentage: number;
    completionRate: number | null;
  };
  shareToken?: string | null; // host view only
  hostedBy?: string; // public view only
}
