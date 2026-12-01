import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search, Swords, CircleQuestionMark, ArrowRight } from "lucide-react";
import { useSearch } from "../queries/reactQueries";

const DIFF = { easy: "Easy", medium: "Medium", hard: "Hard" } as const;

function useDebounced<T>(value: T, ms: number) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

type Item =
  | { kind: "quiz"; key: string; to: string; title: string; meta: string }
  | { kind: "arena"; key: string; to: string; title: string; meta: string }
  | { kind: "all"; key: string; to: string; title: string; meta: string };

// navbar search: live results (quizzes + arenas), keyboard friendly
export default function NavSearch() {
  const navigate = useNavigate();
  const listId = useId();
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const q = useDebounced(text.trim(), 300);
  const { data, isFetching } = useSearch(q);
  const tooShort = text.trim().length < 2;

  const items: Item[] = useMemo(() => {
    if (tooShort || !data) return [];
    const list: Item[] = [
      ...data.quizzes.map((quiz) => ({
        kind: "quiz" as const,
        key: `q-${quiz.id}`,
        to: `/home/quiz/${quiz.id}`,
        title: quiz.title,
        meta: `${DIFF[quiz.difficulty]} · ${quiz.questions} Qs`,
      })),
      ...data.arenas
        .filter((a) => a.quizzes.length > 0)
        .map((arena) => ({
          kind: "arena" as const,
          key: `a-${arena.id}`,
          to: `/home/quiz/${arena.quizzes[0]!.id}`,
          title: arena.title,
          meta: `Arena · ${arena.quizzes.map((x) => DIFF[x.difficulty]).join(" / ")}`,
        })),
    ];
    list.push({
      kind: "all",
      key: "all",
      to: `/home?q=${encodeURIComponent(text.trim())}`,
      title: `See all quizzes matching "${text.trim()}"`,
      meta: "",
    });
    return list;
  }, [data, tooShort, text]);

  // reset highlight when results change
  useEffect(() => setActive(-1), [q]);

  // close on outside click
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) =>
      boxRef.current && !boxRef.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);

  function go(item: Item) {
    navigate(item.to);
    setOpen(false);
    setText("");
    inputRef.current?.blur();
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape") {
      setOpen(false);
      inputRef.current?.blur();
      return;
    }
    if (!items.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (i + 1) % items.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (i <= 0 ? items.length - 1 : i - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      // nothing highlighted -> "see all" (filters the home library)
      go(items[active] ?? items[items.length - 1]!);
    }
  }

  const showPanel = open && !tooShort;
  const quizItems = items.filter((i) => i.kind === "quiz");
  const arenaItems = items.filter((i) => i.kind === "arena");
  const allItem = items.find((i) => i.kind === "all");
  const indexOf = (item: Item) => items.indexOf(item);

  const row = (item: Item) => {
    const i = indexOf(item);
    return (
      <li
        key={item.key}
        id={`${listId}-${i}`}
        role="option"
        aria-selected={i === active}
        onMouseEnter={() => setActive(i)}
        onMouseDown={(e) => e.preventDefault()} // keep focus in the input
        onClick={() => go(item)}
        className={`flex items-center gap-3 px-4 py-2.5 cursor-pointer ${
          i === active ? "bg-[#f0eee5]" : ""
        }`}
      >
        <span className={item.kind === "arena" ? "text-pink" : "text-primary/60"}>
          {item.kind === "arena" ? (
            <Swords className="w-4 h-4" />
          ) : (
            <CircleQuestionMark className="w-4 h-4" />
          )}
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-semibold text-primary truncate">
            {item.title}
          </span>
          <span className="block text-xs text-[#504448]/70">{item.meta}</span>
        </span>
      </li>
    );
  };

  return (
    <div ref={boxRef} className="relative hidden lg:block">
      <div className="flex items-center gap-1 bg-background-color-secondary px-4 py-2 rounded-full w-96 text-text-body-variant">
        <span>
          <Search className="w-4 h-4" />
        </span>
        <input
          ref={inputRef}
          className="bg-transparent border-none outline-none text-sm w-full placeholder:text-[#504448]/50 py-2 px-2"
          type="text"
          placeholder="Search for quizzes, topics..."
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          role="combobox"
          aria-expanded={showPanel}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        />
      </div>

      {showPanel && (
        <div className="absolute left-0 top-full mt-2 w-[28rem] bg-white rounded-xl shadow-xl border border-[#d3c2c8]/20 z-50 overflow-hidden">
          {!data && isFetching ? (
            <p className="px-4 py-4 text-sm text-[#504448]">Searching...</p>
          ) : (
            <ul id={listId} role="listbox" className="py-2 max-h-[70vh] overflow-y-auto">
              {quizItems.length > 0 && (
                <li className="px-4 pt-1 pb-1 text-[10px] font-bold uppercase tracking-widest text-[#504448]">
                  Quizzes
                </li>
              )}
              {quizItems.map(row)}
              {arenaItems.length > 0 && (
                <li className="px-4 pt-3 pb-1 text-[10px] font-bold uppercase tracking-widest text-[#504448]">
                  Arenas
                </li>
              )}
              {arenaItems.map(row)}
              {quizItems.length === 0 && arenaItems.length === 0 && (
                <li className="px-4 py-3 text-sm text-[#504448]">
                  No quizzes or arenas found.
                </li>
              )}
              {allItem && (
                <li
                  id={`${listId}-${indexOf(allItem)}`}
                  role="option"
                  aria-selected={indexOf(allItem) === active}
                  onMouseEnter={() => setActive(indexOf(allItem))}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => go(allItem)}
                  className={`mt-1 border-t border-[#d3c2c8]/30 flex items-center justify-between px-4 py-3 text-sm font-bold text-pink cursor-pointer ${
                    indexOf(allItem) === active ? "bg-[#f0eee5]" : ""
                  }`}
                >
                  <span className="truncate">{allItem.title}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </li>
              )}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
