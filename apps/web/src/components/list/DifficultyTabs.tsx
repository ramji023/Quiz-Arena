import type { DifficultyFilter } from "../../types/pagination";

const TABS: { value: DifficultyFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "easy", label: "Easy" },
  { value: "medium", label: "Medium" },
  { value: "hard", label: "Hard" },
];

// All / Easy / Medium / Hard tabs (same design as the home quiz library header)
export default function DifficultyTabs({
  value,
  onChange,
}: {
  value: DifficultyFilter;
  onChange: (value: DifficultyFilter) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="Filter by difficulty"
      className="flex items-center gap-4 bg-[#f0eee5] p-1 rounded-2xl"
    >
      {TABS.map((tab) => {
        const active = tab.value === value;
        return (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => !active && onChange(tab.value)}
            className={
              active
                ? "px-6 py-2 bg-primary text-white rounded-xl text-sm font-bold"
                : "px-6 py-2 text-[#504448]/70 hover:text-primary rounded-xl text-sm font-bold transition-colors"
            }
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
