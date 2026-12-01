import { Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { SignalEvent } from "../../shared/types";

interface SignalsSectionProps {
  signals: SignalEvent[];
  expanded: boolean;
  isAdmin: boolean;
  clearing: boolean;
  onExpandAll: () => void;
  onClearSignals: () => void;
  onOpenTarget: (type: "vps" | "web", id: string) => void;
}

function formatLocalSignalTime(ts: number, fallback: string): string {
  if (!Number.isFinite(ts) || ts <= 0) return fallback;
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function SignalsSection({
  signals,
  expanded,
  isAdmin,
  clearing,
  onExpandAll,
  onClearSignals,
  onOpenTarget,
}: SignalsSectionProps) {
  const { t } = useTranslation();
  const [confirmClear, setConfirmClear] = useState(false);
  const list = expanded ? signals : signals.slice(0, 4);

  useEffect(() => {
    if (!confirmClear) return;
    const timer = window.setTimeout(() => setConfirmClear(false), 3500);
    return () => window.clearTimeout(timer);
  }, [confirmClear]);

  const handleClearClick = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    setConfirmClear(false);
    onClearSignals();
  };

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

        <div className="flex items-center gap-2">
          {isAdmin && signals.length > 0 && (
            <button
              type="button"
              disabled={clearing}
              onClick={handleClearClick}
              className={`inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-medium transition-colors disabled:opacity-60 ${
                confirmClear
                  ? "bg-[var(--carmine)] text-white"
                  : "text-[var(--ink-secondary)] hover:bg-[var(--bg-recessed)] hover:text-[var(--carmine)]"
              }`}
            >
              <Trash2 size={12.5} />
              <span>{confirmClear ? t("signals.confirmClearBtn") : t("signals.clearBtn")}</span>
            </button>
          )}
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
                  {formatLocalSignalTime(item.ts, item.time)}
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
