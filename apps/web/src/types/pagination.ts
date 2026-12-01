// shape returned by every paginated endpoint on the http server
export interface ListMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface Paginated<T> {
  data: T[];
  meta: ListMeta;
}

export type Difficulty = "easy" | "medium" | "hard";
export type DifficultyFilter = Difficulty | "all";

export type DateRange = "all" | "7d" | "30d" | "90d" | "custom";
