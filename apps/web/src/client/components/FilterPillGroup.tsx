import type { LucideIcon } from "lucide-react";
import { motion } from "motion/react";
import { useId } from "react";
import { cn } from "../utils/cn";
import { SPRING_SNAPPY } from "./MotionPrimitives";

interface FilterOption<T extends string> {
  value: T;
  label: string;
  icon?: LucideIcon;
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
  const groupId = useId();

  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-1">
      {options.map((opt) => {
        const active = value === opt.value;
        const Icon = opt.icon;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={cn(
              "relative inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-medium transition-colors",
              active
                ? "text-[var(--ink-primary)]"
                : "text-[var(--ink-secondary)] hover:bg-[var(--bg-recessed)] hover:text-[var(--ink-primary)]",
            )}
          >
            {active && (
              <motion.span
                layoutId={`filter-pill-${groupId}`}
                transition={SPRING_SNAPPY}
                className="liquid-glass-lens absolute inset-0 rounded-full"
              />
            )}
            {Icon && (
              <Icon
                size={12}
                strokeWidth={1.9}
                className={cn(
                  "relative z-10 shrink-0",
                  active ? "text-[var(--cobalt)]" : "opacity-75",
                )}
              />
            )}
            <span className="relative z-10">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
