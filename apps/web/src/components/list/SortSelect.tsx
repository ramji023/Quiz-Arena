import { ArrowDownWideNarrow } from "lucide-react";

// "Sort by:" dropdown (same design as the home quiz library header)
export default function SortSelect<S extends string>({
  value,
  options,
  onChange,
}: {
  value: S;
  options: { value: S; label: string }[];
  onChange: (value: S) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-[#504448] text-sm font-bold">
      <span>
        <ArrowDownWideNarrow />
      </span>
      <span>Sort by:</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as S)}
        className="bg-transparent border-none focus:ring-0 text-primary font-black cursor-pointer p-0"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}
