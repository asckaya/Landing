import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { BillingMode, VpsNode } from "../../shared/types";
import { computeNodeQuota } from "../utils/quota";
import { FilterPillGroup } from "./FilterPillGroup";
import { ModePill, QuotaBar } from "./QuotaBar";

interface QuotaSectionProps {
  nodes: VpsNode[];
  onSelectNode: (id: string) => void;
}

type QuotaFilter = "all" | BillingMode | "warn";

export function QuotaSection({ nodes, onSelectNode }: QuotaSectionProps) {
  const { t } = useTranslation();
  const [filter, setFilter] = useState<QuotaFilter>("all");

  const filterOptions: ReadonlyArray<{ value: QuotaFilter; label: string }> = [
    { value: "all", label: t("quota.filters.all") },
    { value: "both", label: t("quota.filters.both") },
    { value: "out", label: t("quota.filters.out") },
    { value: "in", label: t("quota.filters.in") },
    { value: "warn", label: t("quota.filters.warn") },
  ];

  const filtered = nodes.filter((n) => {
    if (filter === "all") return true;
    if (filter === "warn") return computeNodeQuota(n).severity !== "ok";
    return n.billingMode === filter;
  });

  const warnCount = nodes.filter((n) => computeNodeQuota(n).severity !== "ok").length;

  return (
    <section aria-label={t("quota.aria")} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-2.5">
          <h2 className="m-0 text-[16px] font-semibold tracking-[-0.015em] text-[var(--ink-primary)]">
            {t("quota.title")}
          </h2>
          <span className="font-mono-num text-[12px] text-[var(--ink-muted)]">
            {warnCount > 0
              ? t("quota.subtitleWarn", { count: filtered.length, warn: warnCount })
              : t("quota.subtitleOk", { count: filtered.length })}
          </span>
        </div>

        <FilterPillGroup
          label={t("quota.filterAria")}
          value={filter}
          options={filterOptions}
          onChange={setFilter}
        />
      </div>

      <div className="surface-card overflow-hidden rounded-[14px]">
        <div className="hidden grid-cols-[minmax(200px,1.25fr)_110px_minmax(220px,1.7fr)_132px_124px] gap-4 border-b border-[var(--border-hairline)] bg-[var(--bg-surface-hover)] px-5 py-2.5 text-[11.5px] font-medium text-[var(--ink-muted)] lg:grid">
          <span>{t("quota.colNode")}</span>
          <span>{t("quota.colMode")}</span>
          <span>{t("quota.colUsage")}</span>
          <span className="text-right">{t("quota.colCounted")}</span>
          <span className="text-right">{t("quota.colProjected")}</span>
        </div>

        {filtered.length === 0 ? (
          <div className="py-10 text-center text-[13px] text-[var(--ink-muted)]">
            {t("quota.empty")}
          </div>
        ) : (
          filtered.map((n) => {
            const q = computeNodeQuota(n);
            const pctColor =
              q.severity === "crit"
                ? "var(--carmine)"
                : q.severity === "warn"
                  ? "var(--amber)"
                  : "var(--ink-muted)";
            const projectedText = t(
              q.projectedPct >= 100 ? "quota.projectedOver" : "quota.projectedOk",
              { pct: q.projectedPct.toFixed(0) },
            );

            return (
              <div
                key={n.id}
                role="button"
                tabIndex={0}
                onClick={() => onSelectNode(n.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectNode(n.id);
                  }
                }}
                className="flex cursor-pointer flex-col gap-3 border-b border-[var(--border-subtle)] px-4 py-3.5 transition-colors last:border-b-0 hover:bg-[var(--bg-surface-hover)] sm:px-5 lg:grid lg:grid-cols-[minmax(200px,1.25fr)_110px_minmax(220px,1.7fr)_132px_124px] lg:items-center lg:gap-4"
              >
                <div className="flex items-center justify-between gap-2 lg:justify-start">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="font-mono-num shrink-0 rounded bg-[var(--bg-recessed)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)]">
                      {n.iata}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-[13.5px] font-medium text-[var(--ink-primary)]">
                        {n.name}
                      </div>
                      <div className="text-[11.5px] text-[var(--ink-muted)]">
                        {t("quota.resetCycle", { day: n.resetDay, left: q.daysLeft })}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5 lg:hidden">
                    <ModePill mode={n.billingMode} />
                  </div>
                </div>
                <div className="hidden lg:block">
                  <ModePill mode={n.billingMode} />
                </div>
                <div className="flex flex-col gap-1.5">
                  <QuotaBar node={n} quota={q} size="lg" />
                  <div className="font-mono-num flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--ink-muted)]">
                    <span
                      className={
                        n.billingMode === "out"
                          ? "opacity-60"
                          : "font-medium text-[var(--ink-secondary)]"
                      }
                    >
                      ↓ {t("quota.inbound")} {n.rxUsedTB.toFixed(2)} TB
                      {n.billingMode === "out" ? t("quota.exempt") : ""}
                    </span>
                    <span
                      className={
                        n.billingMode === "in"
                          ? "opacity-60"
                          : "font-medium text-[var(--ink-secondary)]"
                      }
                    >
                      ↑ {t("quota.outbound")} {n.txUsedTB.toFixed(2)} TB
                      {n.billingMode === "in" ? t("quota.exempt") : ""}
                    </span>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 lg:block lg:text-right">
                  <div>
                    <div className="font-mono-num text-[13px] font-medium text-[var(--ink-primary)]">
                      {q.counted.toFixed(2)} / {n.quotaLimitTB.toFixed(1)} TB
                    </div>
                    <div
                      className="font-mono-num text-[11.5px]"
                      style={{ color: pctColor, fontWeight: q.severity !== "ok" ? 600 : 400 }}
                    >
                      {q.pct.toFixed(1)}% · {t("quota.threshold", { pct: n.alertThreshold })}
                    </div>
                  </div>

                  <span
                    className={`font-mono-num inline-flex h-6 items-center rounded-[6px] px-2 text-[11px] lg:hidden ${
                      q.projectedPct >= 100
                        ? "border border-[var(--amber-border)] bg-[var(--amber-soft)] text-[var(--amber)]"
                        : "bg-[var(--bg-recessed)] text-[var(--ink-secondary)]"
                    }`}
                  >
                    {projectedText}
                  </span>
                </div>
                <div className="hidden justify-end lg:flex">
                  <span
                    className={`font-mono-num inline-flex h-6 items-center rounded-[6px] px-2 text-[11px] whitespace-nowrap ${
                      q.projectedPct >= 100
                        ? "border border-[var(--amber-border)] bg-[var(--amber-soft)] text-[var(--amber)]"
                        : "bg-[var(--bg-recessed)] text-[var(--ink-secondary)]"
                    }`}
                  >
                    {projectedText}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
