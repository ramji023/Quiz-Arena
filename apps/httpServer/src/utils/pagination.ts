import { z } from "zod"; // import z class from zod

/*
 * Shared contract for every paginated list endpoint.
 *
 * request : ?page=1&limit=12&difficulty=all|easy|medium|hard&sort=<endpoint specific>&q=<search>
 * response: { data: T[], meta: { page, limit, total, totalPages } }
 *
 * Invalid or missing values fall back to defaults instead of failing,
 * so a hand-edited URL never breaks the page.
 */

export const DIFFICULTIES = ["easy", "medium", "hard"] as const;
export type DifficultyFilter = (typeof DIFFICULTIES)[number] | "all";

export const DATE_RANGES = ["all", "7d", "30d", "90d", "custom"] as const;
export type DateRange = (typeof DATE_RANGES)[number];

export const MAX_LIMIT = 50;

export interface ListQuery<S extends string> {
  page: number;
  limit: number;
  skip: number; // ready to pass to prisma `skip`
  difficulty: DifficultyFilter;
  sort: S;
  q: string; // trimmed search text, "" when absent
}

export interface ListMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

// parse common list params from req.query
export function parseListQuery<S extends string>(
  query: unknown,
  options: { sorts: readonly [S, ...S[]]; defaultSort?: S; defaultLimit?: number },
): ListQuery<S> {
  const defaultSort = options.defaultSort ?? options.sorts[0];
  const defaultLimit = options.defaultLimit ?? 12;

  const schema = z.object({
    page: z.coerce.number().int().min(1).catch(1),
    limit: z.coerce.number().int().min(1).max(MAX_LIMIT).catch(defaultLimit),
    difficulty: z.enum(["all", ...DIFFICULTIES]).catch("all"),
    sort: z.enum(options.sorts).catch(defaultSort),
    q: z.string().trim().max(100).catch(""),
  });

  const raw = (query ?? {}) as Record<string, unknown>;
  const parsed = schema.parse({
    page: raw.page ?? 1,
    limit: raw.limit ?? defaultLimit,
    difficulty: raw.difficulty ?? "all",
    sort: raw.sort ?? defaultSort,
    q: raw.q ?? "",
  });

  return {
    ...parsed,
    sort: parsed.sort as S,
    skip: (parsed.page - 1) * parsed.limit,
  };
}

// prisma `where` fragment for the difficulty filter (empty object for "all")
export function difficultyWhere(difficulty: DifficultyFilter) {
  return difficulty === "all" ? {} : { difficulty };
}

/*
 * parse ?range=all|7d|30d|90d|custom&from=YYYY-MM-DD&to=YYYY-MM-DD
 * returns the range plus { gte, lte } dates (undefined = unbounded)
 */
export function parseDateRange(query: unknown, now: Date = new Date()) {
  const raw = (query ?? {}) as Record<string, unknown>;
  const range = z.enum(DATE_RANGES).catch("all").parse(raw.range ?? "all");
  const date = z.coerce.date().optional().catch(undefined);

  let gte: Date | undefined;
  let lte: Date | undefined;

  if (range === "7d" || range === "30d" || range === "90d") {
    gte = new Date(now);
    gte.setDate(gte.getDate() - parseInt(range, 10));
  } else if (range === "custom") {
    /*
     * the client sends full ISO timestamps for the user's local day bounds
     * (start of "from" day, end of "to" day). A bare YYYY-MM-DD is treated
     * as a whole UTC day.
     */
    let fromRaw = raw.from;
    let toRaw = raw.to;
    gte = date.parse(fromRaw);
    lte = date.parse(toRaw);
    // swap if the user picked them backwards
    if (gte && lte && gte > lte) {
      [gte, lte] = [lte, gte];
      [fromRaw, toRaw] = [toRaw, fromRaw];
    }
    // make a date-only "to" inclusive of the whole day
    if (lte && typeof toRaw === "string" && /^\d{4}-\d{2}-\d{2}$/.test(toRaw)) {
      lte.setUTCHours(23, 59, 59, 999);
    }
  }

  return { range, gte, lte };
}

// prisma DateTime filter for a parsed range (undefined when unbounded)
export function dateWhere({ gte, lte }: { gte?: Date; lte?: Date }) {
  if (!gte && !lte) return undefined;
  return { ...(gte && { gte }), ...(lte && { lte }) };
}

// build the paginated response body
export function paginated<T>(
  data: T[],
  total: number,
  { page, limit }: { page: number; limit: number },
  message = "Fetched successfully",
) {
  const meta: ListMeta = {
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
  return { data, meta, message };
}
