import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import type { DateRange, DifficultyFilter } from "../types/pagination";

// "2026-11-20" -> ISO timestamp of the start/end of that day in the user's timezone
export function localDayBound(day: string, edge: "start" | "end") {
  const [y, m, d] = day.split("-").map(Number);
  if (!y || !m || !d) return day; // let the server ignore it
  const date =
    edge === "start"
      ? new Date(y, m - 1, d, 0, 0, 0, 0)
      : new Date(y, m - 1, d, 23, 59, 59, 999);
  return date.toISOString();
}

const DIFFICULTIES: DifficultyFilter[] = ["all", "easy", "medium", "hard"];
const RANGES: DateRange[] = ["all", "7d", "30d", "90d", "custom"];

/*
 * Keeps list filters in the URL (?difficulty=hard&sort=newest&page=2)
 * so refresh, back button and shared links keep the same view.
 *
 * - changing a filter resets page to 1 and replaces the history entry
 * - changing page pushes a history entry (back button goes to previous page)
 * - default values are removed from the URL to keep it clean
 */
export default function useListParams<S extends string>({
  sorts,
  defaultSort = sorts[0],
}: {
  sorts: readonly S[];
  defaultSort?: S;
}) {
  const [searchParams, setSearchParams] = useSearchParams();

  // read + validate values from the URL
  const pageRaw = Number(searchParams.get("page"));
  const page = Number.isInteger(pageRaw) && pageRaw > 0 ? pageRaw : 1;

  const difficultyRaw = searchParams.get("difficulty") as DifficultyFilter;
  const difficulty = DIFFICULTIES.includes(difficultyRaw)
    ? difficultyRaw
    : "all";

  const sortRaw = searchParams.get("sort") as S;
  const sort = sorts.includes(sortRaw) ? sortRaw : (defaultSort as S);

  const q = searchParams.get("q") ?? "";

  const rangeRaw = searchParams.get("range") as DateRange;
  const range = RANGES.includes(rangeRaw) ? rangeRaw : "all";
  const from = searchParams.get("from") ?? "";
  const to = searchParams.get("to") ?? "";

  const defaults: Record<string, string> = {
    page: "1",
    difficulty: "all",
    sort: defaultSort as string,
    q: "",
    range: "all",
    from: "",
    to: "",
  };

  // write a set of changes to the URL
  const update = useCallback(
    (changes: Record<string, string | number>, resetPage: boolean) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [key, value] of Object.entries(changes)) {
            const str = String(value);
            if (str === "" || str === defaults[key]) next.delete(key);
            else next.set(key, str);
          }
          if (resetPage) next.delete("page");
          return next;
        },
        { replace: resetPage },
      );
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [setSearchParams, defaultSort],
  );

  const setPage = useCallback(
    (value: number) => update({ page: value }, false),
    [update],
  );
  const setDifficulty = useCallback(
    (value: DifficultyFilter) => update({ difficulty: value }, true),
    [update],
  );
  const setSort = useCallback(
    (value: S) => update({ sort: value }, true),
    [update],
  );
  const setQuery = useCallback(
    (value: string) => update({ q: value.trim() }, true),
    [update],
  );
  const setRange = useCallback(
    (value: DateRange, custom?: { from: string; to: string }) =>
      update(
        {
          range: value,
          from: value === "custom" ? (custom?.from ?? "") : "",
          to: value === "custom" ? (custom?.to ?? "") : "",
        },
        true,
      ),
    [update],
  );
  const reset = useCallback(
    () => update({ ...defaults }, true),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [update],
  );

  // params object to send to the API (and to use in react-query keys)
  const apiParams = useMemo(
    () => ({
      page,
      difficulty,
      sort,
      ...(q && { q }),
      ...(range !== "all" && { range }),
      // URL keeps YYYY-MM-DD; the API gets the user's local day bounds
      ...(range === "custom" && from && { from: localDayBound(from, "start") }),
      ...(range === "custom" && to && { to: localDayBound(to, "end") }),
    }),
    [page, difficulty, sort, q, range, from, to],
  );

  return {
    page,
    difficulty,
    sort,
    q,
    range,
    from,
    to,
    apiParams,
    setPage,
    setDifficulty,
    setSort,
    setQuery,
    setRange,
    reset,
  };
}
