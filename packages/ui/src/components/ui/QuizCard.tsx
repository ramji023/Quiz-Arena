import {
  Bookmark,
  CircleQuestionMark,
  Clock10,
  StarIcon,
  UsersRound,
} from "lucide-react";

interface QuizPropType {
  id: string;
  title: string;
  description?: string;
  difficulty: "easy" | "medium" | "hard";
  thumbnails: string;
  playersCount?: number;
  ratingAvg?: number;
  ratingCount?: number;
  isSaved?: boolean;
  _count: {
    questions: number;
  };
}
export default function QuizCard({
  quiz,
  navigation,
  onToggleSave,
}: {
  quiz: QuizPropType;
  navigation: (id: string) => void;
  onToggleSave?: (id: string, save: boolean) => void;
}) {
  const players = quiz.playersCount ?? 0;
  const difficultyLabel =
    quiz.difficulty.charAt(0).toUpperCase() + quiz.difficulty.slice(1);
  return (
    <>
      <div className="bg-[#ffffff] rounded-xl hover:shadow-[0_20px_50px_rgba(59,20,42,0.08)] overflow-hidden cursor-pointer transition-all duration-300 group">
        <div className="h-48 w-full overflow-hidden relative">
          <img
            src={quiz.thumbnails}
            alt="Quiz Thumbnail"
            className="w-full h-full object-cover group-hover:scale-[1.5] transition-transform duration-500"
          />
          <div
            className={`absolute top-4 right-4 backdrop-blur px-3 py-1 rounded-full text-[10px] font-black uppercase  ${
              quiz.difficulty === "easy" ? "bg-white/90 text-primary" : ""
            } ${
              quiz.difficulty === "medium" ? "bg-primary text-white/90" : ""
            } ${quiz.difficulty === "hard" ? "bg-pink text-white/90" : ""}`}
          >
            {difficultyLabel}
          </div>
        </div>
        <div className="px-6 py-4">
          <h3 className="text-lg font-bold text-primary mb-2 truncate">
            {quiz.title}
          </h3>
          <p className="text-[#504448]/70 text-sm mb-6 line-clamp-2 min-h-[2.5rem]">
            {quiz.description}
          </p>
          <div className="flex justify-between text-[#3b142a]/60 text-sm font-medium mb-3">
            <div className="flex items-center gap-1">
              <CircleQuestionMark className="w-4 h-4 group-hover:text-pink" />
              <span> {quiz._count.questions} Qs</span>
            </div>
            <div className="flex items-center gap-1">
              <Clock10 className="w-4 h-4 group-hover:text-pink" />
              <span>{quiz._count.questions * 10} Sec</span>
            </div>
          </div>

          <div className="flex items-center justify-between text-[#3b142a]/60 text-sm font-medium mb-3">
            <div className="flex items-center gap-1">
              <UsersRound className="w-4 h-4 group-hover:text-pink" />
              <span>{players === 0 ? "No" : players} Players</span>
            </div>

            <span
              className="flex gap-1 items-center "
              title={
                quiz.ratingCount
                  ? `${quiz.ratingCount} rating${quiz.ratingCount === 1 ? "" : "s"}`
                  : "No ratings yet"
              }
            >
              <StarIcon className="w-3.5 h-3.5 fill-yellow-500 stroke-yellow-500" />{" "}
              {quiz.ratingCount ? quiz.ratingAvg?.toFixed(1) : "New"}
            </span>
          </div>

          <div className="flex items-center justify-between">
            <div className="flex gap-2">
              <button
                type="button"
                aria-label={quiz.isSaved ? "Remove from saved" : "Save quiz"}
                aria-pressed={!!quiz.isSaved}
                title={quiz.isSaved ? "Remove from saved" : "Save quiz"}
                disabled={!onToggleSave}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleSave?.(quiz.id, !quiz.isSaved);
                }}
                className="transition-transform active:scale-90 hover:text-pink"
              >
                <Bookmark
                  className={`w-6 h-6 ${quiz.isSaved ? "fill-pink stroke-pink" : ""}`}
                />
              </button>
            </div>
            <button
              onClick={() => {
                navigation(quiz.id);
              }}
              className="bg-pink shadow-lg hover:shadow-pink/30 text-white flex items-center gap-2 px-6 py-2.5 rounded-full font-label text-xs font-bold transition-all active:scale-95"
            >
              See Details
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
