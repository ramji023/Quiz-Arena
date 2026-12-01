import { useEffect, useRef, useState } from "react";
import { CalendarDays, ChevronDown, ListFilter } from "lucide-react";
import type { DateRange } from "../../types/pagination";

const PRESETS: { value: Exclude<DateRange, "all" | "custom">; label: string }[] =
  [
    { value: "7d", label: "Last 7 Days" },
    { value: "30d", label: "Last 30 Days" },
    { value: "90d", label: "Last 90 Days" },
  ];

const idle =
  "px-4 py-2 bg-[#eae8df] rounded-lg text-sm font-semibold text-primary flex items-center gap-2 border border-[#d3c2c8]/40 hover:bg-[#f0eee5] transition-colors";
const active =
  "px-4 py-2 bg-primary rounded-lg text-sm font-semibold text-white flex items-center gap-2 border border-primary transition-colors";

// "2026-11-20" -> "Nov 20, 2026"
function prettyDay(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  if (!y || !m || !d) return day;
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function rangeLabel(range: DateRange, from: string, to: string) {
  if (range === "custom") {
    if (from && to) return `${prettyDay(from)} – ${prettyDay(to)}`;
    if (from) return `Since ${prettyDay(from)}`;
    if (to) return `Until ${prettyDay(to)}`;
    return "Custom Range";
  }
  return PRESETS.find((p) => p.value === range)?.label ?? "Date Range";
}

// "All Sessions" + date range dropdown (same buttons as the History filter bar)
export default function DateRangeFilter({
  range,
  from,
  to,
  onChange,
}: {
  range: DateRange;
  from: string;
  to: string;
  onChange: (range: DateRange, custom?: { from: string; to: string }) => void;
}) {
  const [open, setOpen] = useState(false);
  const [customFrom, setCustomFrom] = useState(from);
  const [customTo, setCustomTo] = useState(to);
  const ref = useRef<HTMLDivElement>(null);
  const today = new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD, local

  // keep the inputs in sync with the URL
  useEffect(() => {
    setCustomFrom(from);
    setCustomTo(to);
  }, [from, to]);

  // close on outside click / Escape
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

  function pick(value: DateRange) {
    onChange(value);
    setOpen(false);
  }

  function applyCustom() {
    if (!customFrom && !customTo) return;
    onChange("custom", { from: customFrom, to: customTo });
    setOpen(false);
  }

  const item = (selected: boolean) =>
    `w-full text-left px-4 py-2.5 text-sm font-semibold transition-colors ${
      selected ? "bg-[#f0eee5] text-pink" : "text-primary hover:bg-[#f6f4eb]"
    }`;

  return (
    <div className="flex gap-4">
      <button
        type="button"
        aria-pressed={range === "all"}
        onClick={() => pick("all")}
        className={range === "all" ? active : idle}
      >
        <span>
          <ListFilter />
        </span>{" "}
        All Sessions
      </button>

      <div className="relative" ref={ref}>
        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className={range === "all" ? idle : active}
        >
          <span>
            <CalendarDays />
          </span>{" "}
          {range === "all" ? "Filter by Date" : rangeLabel(range, from, to)}
          <ChevronDown
            className={`w-4 h-4 transition-transform ${open ? "rotate-180" : ""}`}
          />
        </button>

        {open && (
          <div
            role="dialog"
            aria-label="Choose a date range"
            className="absolute left-0 top-full mt-2 w-72 bg-white rounded-xl shadow-xl border border-[#d3c2c8]/20 z-20 overflow-hidden"
          >
            {PRESETS.map((p) => (
              <button
                key={p.value}
                type="button"
                onClick={() => pick(p.value)}
                className={item(range === p.value)}
              >
                {p.label}
              </button>
            ))}
            <div className="border-t border-[#d3c2c8]/30 p-4 space-y-3">
              <p className="text-xs font-bold uppercase tracking-widest text-[#504448]">
                Custom Range
              </p>
              <label className="block text-xs font-semibold text-primary">
                From
                <input
                  type="date"
                  value={customFrom}
                  max={customTo || today}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  className="mt-1 w-full bg-[#f6f4eb] rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#ffd9e4]"
                />
              </label>
              <label className="block text-xs font-semibold text-primary">
                To
                <input
                  type="date"
                  value={customTo}
                  min={customFrom || undefined}
                  max={today}
                  onChange={(e) => setCustomTo(e.target.value)}
                  className="mt-1 w-full bg-[#f6f4eb] rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#ffd9e4]"
                />
              </label>
              <button
                type="button"
                disabled={!customFrom && !customTo}
                onClick={applyCustom}
                className="w-full bg-primary text-white py-2.5 rounded-lg text-sm font-bold hover:opacity-90 transition-opacity disabled:opacity-40"
              >
                Apply
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
