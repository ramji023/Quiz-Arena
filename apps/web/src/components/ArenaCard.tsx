import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Play } from "lucide-react";
import type { Arena } from "../queries/reactQueries";

// week key "2026-W49" -> "Week 49"
const weekLabel = (weekKey: string) => `Week ${Number(weekKey.split("-W")[1])}`;

const DIFFICULTY_LABEL = { easy: "Easy", medium: "Medium", hard: "Hard" };

/*
 * Featured Arena card (same design as the original home-page cards).
 * variant "pink" / "light" alternates the badge + button colours.
 * "Play Arena" opens a small picker to choose the difficulty.
 */
export default function ArenaCard({
  arena,
  variant = "pink",
}: {
  arena: Arena;
  variant?: "pink" | "light";
}) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // close the picker on outside click / Escape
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

  const badge =
    variant === "pink"
      ? "bg-pink text-white"
      : "bg-secondary-container text-primary";
  const button =
    variant === "pink"
      ? "bg-pink text-white"
      : "bg-secondary-container text-primary";
  const icon = variant === "pink" ? "fill-white" : "fill-primary";

  return (
    <div className="group relative h-80 rounded-xl overflow-hidden shadow-xl hover:scale-[1.02] transition-transform duration-500 bg-primary">
      {arena.thumbnail && (
        <img
          src={arena.thumbnail}
          alt=""
          className="absolute inset-0 w-full h-full object-cover group-hover:scale-110 transition-transform duration-700"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-primary via-primary/40 to-transparent"></div>
      <div className="absolute bottom-0 left-0 p-8 w-full">
        <span
          className={`px-3 py-1 ${badge} text-[10px] font-bold uppercase rounded-full mb-3 inline-block tracking-widest`}
        >
          {arena.isCurrent ? "This week's arena" : weekLabel(arena.weekKey)}
        </span>
        <h4 className="text-2xl font-bold text-[#e7e3c3] mb-2 line-clamp-2">
          {arena.title}
        </h4>
        <p className="text-[#e7e3c3]/70 text-sm mb-6 line-clamp-2">
          {arena.description}
        </p>
        <div className="relative inline-block" ref={ref}>
          <button
            type="button"
            aria-haspopup="menu"
            aria-expanded={open}
            disabled={arena.quizzes.length === 0}
            onClick={() => setOpen((v) => !v)}
            className={`${button} px-6 py-3 rounded-full text-sm font-bold flex items-center gap-2 transition-all hover:shadow-[0_0_20px_rgba(255,49,159,0.4)] disabled:opacity-60`}
          >
            Play Arena{" "}
            <span>
              <Play className={`w-4 h-4 ${icon}`} />
            </span>
          </button>
          {open && (
            <div
              role="menu"
              aria-label="Choose a difficulty"
              className="absolute left-0 bottom-full mb-2 w-56 bg-white rounded-xl shadow-xl overflow-hidden z-20"
            >
              <p className="px-4 pt-3 pb-1 text-[10px] font-bold uppercase tracking-widest text-[#504448]">
                Choose difficulty
              </p>
              {arena.quizzes.map((quiz) => (
                <button
                  key={quiz.id}
                  type="button"
                  role="menuitem"
                  onClick={() => navigate(`/home/quiz/${quiz.id}`)}
                  className="w-full flex items-center justify-between px-4 py-3 text-sm font-semibold text-primary hover:bg-[#f0eee5] transition-colors"
                >
                  <span>{DIFFICULTY_LABEL[quiz.difficulty]}</span>
                  <span className="text-xs font-normal text-[#504448]">
                    {quiz.questions} Qs ·{" "}
                    {quiz.players === 0 ? "New" : `${quiz.players} played`}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// placeholder while loading / before the first arenas exist
export function ArenaCardPlaceholder({ message }: { message?: string }) {
  return (
    <div className="relative h-80 rounded-xl overflow-hidden shadow-xl bg-primary/90">
      <div className="absolute inset-0 bg-gradient-to-t from-primary via-primary/60 to-[#b07993]/40 animate-pulse"></div>
      {message && (
        <div className="absolute inset-0 flex items-center justify-center p-8 text-center">
          <p className="text-[#e7e3c3] font-semibold">{message}</p>
        </div>
      )}
    </div>
  );
}
