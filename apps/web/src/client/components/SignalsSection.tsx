import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Bell,
  CheckCircle2,
  Clock,
  Globe,
  OctagonAlert,
  Server,
  Trash2,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { SignalEvent } from "../../shared/types";
import { SPRING_GENTLE } from "./MotionPrimitives";
import { SectionIcon } from "./NodeEmblems";

interface SignalsSectionProps {
  signals: SignalEvent[];
  expanded: boolean;
  isAdmin: boolean;
  notificationCount: number;
  clearing: boolean;
  onExpandAll: () => void;
  onOpenNotifications: () => void;
  onClearSignals: () => void;
  onOpenTarget: (type: "vps" | "web", id: string) => void;
}

function formatLocalSignalTime(ts: number, fallback: string): string {
  if (!Number.isFinite(ts) || ts <= 0) return fallback;
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function SeverityBadge({ level }: { level: SignalEvent["level"] }) {
  if (level === "alert") {
    return (
      <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[var(--carmine-border)] bg-[var(--carmine-soft)] text-[var(--carmine)]">
        <OctagonAlert size={12.5} strokeWidth={2} />
      </span>
    );
  }
  if (level === "warn") {
    return (
      <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[var(--amber-border)] bg-[var(--amber-soft)] text-[var(--amber)]">
        <AlertTriangle size={12.5} strokeWidth={2} />
      </span>
    );
  }
  return (
    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[var(--jade-border)] bg-[var(--jade-soft)] text-[var(--jade)]">
      <CheckCircle2 size={12.5} strokeWidth={2} />
    </span>
  );
}

export function SignalsSection({
  signals,
  expanded,
  isAdmin,
  notificationCount,
  clearing,
  onExpandAll,
  onOpenNotifications,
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
        <div className="flex items-center gap-2.5">
          <SectionIcon icon={Activity} tone="amber" />
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <h2 className="m-0 text-[16px] font-semibold tracking-[-0.015em] text-[var(--ink-primary)]">
              {t("signals.title")}
            </h2>
            <span className="font-mono-num text-[12px] text-[var(--ink-muted)]">
              {t("signals.subtitle")}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenNotifications}
              className="inline-flex h-7 items-center gap-1.5 rounded-full border border-[var(--cobalt-border)] bg-[var(--cobalt-soft)] px-3 text-[12px] font-medium text-[var(--cobalt)] transition-opacity hover:opacity-85"
            >
              <Bell size={12.5} strokeWidth={2} />
              <span>{t("signals.notifyBtn")}</span>
              {notificationCount > 0 && (
                <span className="font-mono-num rounded-full bg-[var(--cobalt)] px-1.5 text-[10px] text-white">
                  {notificationCount}
                </span>
              )}
            </button>
          )}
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
              className="inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[12px] font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-recessed)] hover:text-[var(--ink-primary)]"
            >
              <span>{t("signals.viewAll").replace(/\s*→$/, "")}</span>
              <ArrowUpRight size={13} className="shrink-0 opacity-75" />
            </button>
          )}
        </div>
      </div>

      <div className="surface-card rounded-[22px] px-4 py-1.5 sm:px-5">
        {list.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-10 text-center text-[13px] text-[var(--ink-muted)]">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--jade-border)] bg-[var(--jade-soft)] text-[var(--jade)]">
              <CheckCircle2 size={16} />
            </span>
            <span>{t("signals.empty")}</span>
          </div>
        ) : (
          <AnimatePresence initial={false} mode="popLayout">
            {list.map((item) => {
              const TargetIcon = item.targetType === "vps" ? Server : Globe;
              return (
                <motion.div
                  key={item.id}
                  layout
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: -12 }}
                  transition={SPRING_GENTLE}
                  className="flex flex-col gap-2 border-b border-[var(--border-subtle)] py-3 last:border-b-0 sm:grid sm:grid-cols-[132px_26px_minmax(0,1fr)_auto] sm:items-center sm:gap-3.5"
                >
                  <div className="flex items-center justify-between gap-2 sm:contents">
                    <div className="font-mono-num inline-flex items-center gap-1.5 text-[11.5px] text-[var(--ink-muted)]">
                      <Clock size={11} className="shrink-0 opacity-65" />
                      <span>{formatLocalSignalTime(item.ts, item.time)}</span>
                    </div>
                    <div className="hidden justify-center sm:flex">
                      <SeverityBadge level={item.level} />
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenTarget(item.targetType, item.targetId)}
                      className="font-mono-num inline-flex items-center gap-1 rounded-full bg-[var(--bg-recessed)] px-2.5 py-0.5 text-[11px] text-[var(--ink-secondary)] transition-colors hover:bg-[var(--border-hairline)] hover:text-[var(--ink-primary)] sm:hidden"
                    >
                      <TargetIcon size={10.5} className="shrink-0 opacity-75" />
                      <span>{item.targetLabel}</span>
                      <ArrowUpRight size={10} className="shrink-0 opacity-65" />
                    </button>
                  </div>

                  <div className="flex items-start gap-2.5 text-[13px] leading-[1.48] text-[var(--ink-primary)] sm:block sm:text-[13.5px]">
                    <span className="mt-0.5 sm:hidden">
                      <SeverityBadge level={item.level} />
                    </span>
                    <span>
                      {item.title}{" "}
                      <span className="text-[var(--ink-secondary)]">— {item.detail}</span>
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenTarget(item.targetType, item.targetId)}
                    className="font-mono-num hidden items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--bg-recessed)] px-3 py-1 text-[11.5px] text-[var(--ink-secondary)] transition-colors hover:bg-[var(--border-hairline)] hover:text-[var(--ink-primary)] sm:inline-flex"
                  >
                    <TargetIcon size={11.5} className="shrink-0 opacity-75" />
                    <span>{item.targetLabel}</span>
                    <ArrowUpRight size={11} className="shrink-0 opacity-65" />
                  </button>
                </motion.div>
              );
            })}
          </AnimatePresence>
        )}
      </div>
    </section>
  );
}
