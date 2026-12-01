import { cn } from "../utils/cn";

interface FilterOption<T extends string> {
  value: T;
  label: string;
}

interface FilterPillGroupProps<T extends string> {
  label: string;
  value: T;
  options: ReadonlyArray<FilterOption<T>>;
  onChange: (next: T) => void;
}

export function FilterPillGroup<T extends string>({
  label,
  value,
  options,
  onChange,
}: FilterPillGroupProps<T>) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-1">
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          onClick={() => onChange(opt.value)}
          className={cn(
            "h-7 rounded-full border px-2.5 text-[12px] font-medium transition-all",
            value === opt.value
              ? "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs"
              : "border-transparent text-[var(--ink-secondary)] hover:bg-[var(--bg-recessed)] hover:text-[var(--ink-primary)]",
          )}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}
