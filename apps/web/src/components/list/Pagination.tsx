import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ListMeta } from "../../types/pagination";

export type PageItem = number | "ellipsis-left" | "ellipsis-right";

/*
 * page buttons to render, e.g. for page 6 of 12:
 * [1, "ellipsis-left", 5, 6, 7, "ellipsis-right", 12]
 */
export function getPageItems(
  current: number,
  totalPages: number,
  siblings = 1,
): PageItem[] {
  const range = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, i) => from + i);
  // always render the same number of slots so the bar doesn't jump around
  const slots = 5 + siblings * 2; // first, last, current, 2 ellipses, siblings
  if (totalPages <= slots) return range(1, totalPages);

  const edgeCount = 3 + siblings * 2; // pages shown next to a single ellipsis
  // near the start: 1 2 3 4 5 … 12
  if (current <= siblings + 3) {
    return [...range(1, edgeCount), "ellipsis-right", totalPages];
  }
  // near the end: 1 … 8 9 10 11 12
  if (current >= totalPages - (siblings + 2)) {
    return [1, "ellipsis-left", ...range(totalPages - edgeCount + 1, totalPages)];
  }
  // middle: 1 … 5 6 7 … 12
  return [
    1,
    "ellipsis-left",
    ...range(current - siblings, current + siblings),
    "ellipsis-right",
    totalPages,
  ];
}

const baseBtn =
  "w-8 h-8 rounded flex items-center justify-center transition-colors";
const idleBtn = `${baseBtn} bg-white border border-[#d3c2c8]/20 text-primary hover:bg-[#fbf9f0] disabled:opacity-30 disabled:hover:bg-white disabled:cursor-not-allowed`;
const activeBtn = `${baseBtn} bg-primary border text-white`;

// pagination bar (same design as the Performance Insights leaderboard footer)
export default function Pagination({
  meta,
  onPageChange,
  itemLabel = "items",
  className = "",
}: {
  meta: ListMeta;
  onPageChange: (page: number) => void;
  itemLabel?: string; // e.g. "quizzes", "sessions", "players"
  className?: string;
}) {
  const { page, limit, total, totalPages } = meta;
  if (total === 0) return null;

  const from = (page - 1) * limit + 1;
  const to = Math.min(page * limit, total);

  return (
    <div
      className={`bg-[#eae8df]/50 px-8 py-6 flex justify-between items-center gap-4 flex-wrap ${className}`}
    >
      <p className="text-xs font-bold text-[#504448] uppercase tracking-wider">
        Showing {from}–{to} of {total} {itemLabel}
      </p>
      {totalPages > 1 && (
        <nav aria-label="Pagination" className="flex gap-2 text-xs font-bold">
          <button
            type="button"
            aria-label="Previous page"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            className={idleBtn}
          >
            <ChevronLeft />
          </button>
          {getPageItems(page, totalPages).map((item) =>
            typeof item === "number" ? (
              <button
                key={item}
                type="button"
                aria-current={item === page ? "page" : undefined}
                onClick={() => item !== page && onPageChange(item)}
                className={item === page ? activeBtn : idleBtn}
              >
                {item}
              </button>
            ) : (
              <span
                key={item}
                className="w-8 h-8 flex items-center justify-center text-[#504448]"
              >
                …
              </span>
            ),
          )}
          <button
            type="button"
            aria-label="Next page"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            className={idleBtn}
          >
            <ChevronRight />
          </button>
        </nav>
      )}
    </div>
  );
}
