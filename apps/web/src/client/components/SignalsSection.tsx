import { useTranslation } from "react-i18next";
import type { SignalEvent } from "../../shared/types";

interface SignalsSectionProps {
  signals: SignalEvent[];
  expanded: boolean;
  onExpandAll: () => void;
  onOpenTarget: (type: "vps" | "web", id: string) => void;
}

export function SignalsSection({
  signals,
  expanded,
  onExpandAll,
  onOpenTarget,
}: SignalsSectionProps) {
  const { t } = useTranslation();
  const list = expanded ? signals : signals.slice(0, 4);

  return (
    <section aria-label={t("signals.aria")} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-2.5">
          <h2 className="m-0 text-[16px] font-semibold tracking-[-0.015em] text-[var(--ink-primary)]">
            {t("signals.title")}
          </h2>
          <span className="font-mono-num text-[12px] text-[var(--ink-muted)]">
            {t("signals.subtitle")}
          </span>
        </div>

        {!expanded && (
          <button
            type="button"
            onClick={onExpandAll}
            className="h-7 rounded-full px-2.5 text-[12px] font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-recessed)] hover:text-[var(--ink-primary)]"
          >
            {t("signals.viewAll")}
          </button>
        )}
      </div>

      <div className="surface-card rounded-[14px] px-4 py-1.5 sm:px-5">
        {list.length === 0 ? (
          <div className="py-10 text-center text-[13px] text-[var(--ink-muted)]">
            {t("signals.empty")}
          </div>
        ) : (
          list.map((item) => (
            <div
              key={item.id}
              className="flex flex-col gap-1.5 border-b border-[var(--border-subtle)] py-3 last:border-b-0 sm:grid sm:grid-cols-[118px_14px_minmax(0,1fr)_auto] sm:items-center sm:gap-3.5"
            >
              <div className="flex items-center justify-between gap-2 sm:contents">
                <div className="font-mono-num text-[11.5px] text-[var(--ink-muted)]">
                  {item.time}
                </div>
                <div className="hidden justify-center sm:flex">
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{
                      backgroundColor:
                        item.level === "alert"
                          ? "var(--carmine)"
                          : item.level === "warn"
                            ? "var(--amber)"
                            : "var(--jade)",
                    }}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => onOpenTarget(item.targetType, item.targetId)}
                  className="font-mono-num rounded-[6px] bg-[var(--bg-recessed)] px-2 py-0.5 text-[11px] text-[var(--ink-secondary)] transition-colors hover:bg-[var(--border-hairline)] hover:text-[var(--ink-primary)] sm:hidden"
                >
                  {item.targetLabel}
                </button>
              </div>

              <div className="flex items-start gap-2 text-[13px] leading-[1.48] text-[var(--ink-primary)] sm:block sm:text-[13.5px]">
                <span
                  className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full sm:hidden"
                  style={{
                    backgroundColor:
                      item.level === "alert"
                        ? "var(--carmine)"
                        : item.level === "warn"
                          ? "var(--amber)"
                          : "var(--jade)",
                  }}
                />
                <span>
                  {item.title} <span className="text-[var(--ink-secondary)]">— {item.detail}</span>
                </span>
              </div>

              <button
                type="button"
                onClick={() => onOpenTarget(item.targetType, item.targetId)}
                className="font-mono-num hidden whitespace-nowrap rounded-[6px] bg-[var(--bg-recessed)] px-2.5 py-1 text-[11.5px] text-[var(--ink-secondary)] transition-colors hover:bg-[var(--border-hairline)] hover:text-[var(--ink-primary)] sm:inline-flex"
              >
                {item.targetLabel}
              </button>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
