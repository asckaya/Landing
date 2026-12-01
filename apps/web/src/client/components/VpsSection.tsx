import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { VpsNode } from "../../shared/types";
import { cn } from "../utils/cn";
import { computeNodeQuota, computeSparkPoints, meterColor } from "../utils/quota";
import { FilterPillGroup } from "./FilterPillGroup";
import { ModePill, QuotaBar } from "./QuotaBar";

interface VpsSectionProps {
  nodes: VpsNode[];
  onSelectNode: (id: string) => void;
}

export function VpsSection({ nodes, onSelectNode }: VpsSectionProps) {
  const { t } = useTranslation();
  const [region, setRegion] = useState<"all" | "apac" | "euus">("all");
  const [layout, setLayout] = useState<"grid" | "list">("grid");

  const regionOptions = [
    { value: "all", label: t("vps.regions.all") },
    { value: "apac", label: t("vps.regions.apac") },
    { value: "euus", label: t("vps.regions.euus") },
  ] as const;

  const filtered = nodes.filter((n) => region === "all" || n.regionGroup === region);

  return (
    <section aria-label={t("vps.aria")} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-2.5">
          <h2 className="m-0 text-[16px] font-semibold tracking-[-0.015em] text-[var(--ink-primary)]">
            {t("vps.title")}
          </h2>
          <span className="font-mono-num text-[12px] text-[var(--ink-muted)]">
            {t("vps.onlineCount", { count: filtered.length })}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <FilterPillGroup
            label={t("vps.filterRegionAria")}
            value={region}
            options={regionOptions}
            onChange={setRegion}
          />

          <div
            role="group"
            aria-label={t("vps.layoutAria")}
            className="inline-flex items-center rounded-[8px] bg-[var(--bg-recessed)] p-[2px]"
          >
            {(
              [
                ["grid", t("vps.layoutGrid")],
                ["list", t("vps.layoutList")],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setLayout(key)}
                className={cn(
                  "font-mono-num h-[26px] rounded-[6px] px-2.5 text-[11px] font-medium transition-all",
                  layout === key
                    ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs"
                    : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {layout === "grid" ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((n) => {
            const q = computeNodeQuota(n);
            const valColor =
              q.severity === "crit"
                ? "var(--carmine)"
                : q.severity === "warn"
                  ? "var(--amber)"
                  : "var(--ink-primary)";

            return (
              <button
                key={n.id}
                type="button"
                onClick={() => onSelectNode(n.id)}
                className="surface-card-interactive flex flex-col gap-3.5 rounded-[14px] p-4 text-left sm:px-5 sm:py-[18px]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="font-mono-num flex h-[34px] w-[38px] shrink-0 items-center justify-center rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-recessed)] text-[11px] font-semibold tracking-[0.04em] text-[var(--ink-secondary)]">
                      {n.iata}
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-[14.5px] font-semibold tracking-[-0.015em] text-[var(--ink-primary)]">
                        {n.name}
                      </div>
                      <div className="tabular-nums mt-0.5 truncate text-[11.5px] text-[var(--ink-muted)]">
                        {n.summary}
                      </div>
                    </div>
                  </div>
                  <div className="font-mono-num flex shrink-0 items-center gap-1.5 pt-0.5 text-[11.5px] text-[var(--ink-secondary)]">
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: n.online ? "var(--jade)" : "var(--carmine)" }}
                    />
                    <span>{n.uptime}</span>
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  {[
                    { label: t("vps.cpu"), val: n.cpu, base: "var(--cobalt)" },
                    { label: t("vps.ram"), val: n.ram, base: "var(--ink-secondary)" },
                    { label: t("vps.disk"), val: n.disk, base: "var(--ink-muted)" },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="grid grid-cols-[36px_minmax(0,1fr)_38px] items-center gap-2.5"
                    >
                      <span className="text-[11.5px] text-[var(--ink-secondary)]">
                        {item.label}
                      </span>
                      <div className="h-1 overflow-hidden rounded-full bg-[var(--bg-recessed)]">
                        <div
                          className="h-full rounded-full transition-[width,background-color] duration-500 ease-out"
                          style={{
                            width: `${item.val.toFixed(1)}%`,
                            backgroundColor: meterColor(item.val, item.base),
                          }}
                        />
                      </div>
                      <span className="font-mono-num text-right text-[11.5px] text-[var(--ink-primary)]">
                        {item.val.toFixed(0)}%
                      </span>
                    </div>
                  ))}
                </div>
                <div
                  className="flex flex-col gap-1.5 rounded-[9px] border border-[var(--border-subtle)] bg-[var(--bg-surface-hover)] px-2.5 py-2"
                  title={t("vps.quotaTooltip", {
                    desc: t(`billing.${n.billingMode}.desc`),
                    days: q.daysLeft,
                  })}
                >
                  <div className="flex items-center justify-between gap-2 text-[11.5px]">
                    <span className="inline-flex items-center gap-1.5 text-[var(--ink-secondary)]">
                      <span>{t("vps.cycleTraffic")}</span>
                      <ModePill mode={n.billingMode} />
                    </span>
                    <span
                      className="font-mono-num text-[11px]"
                      style={{
                        color: valColor,
                        fontWeight: q.severity !== "ok" ? 600 : 400,
                      }}
                    >
                      {q.counted.toFixed(2)} / {n.quotaLimitTB.toFixed(1)} TB ({q.pct.toFixed(0)}%)
                    </span>
                  </div>
                  <QuotaBar node={n} quota={q} size="sm" />
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5">
                  <svg
                    className="h-5 w-[72px] shrink-0"
                    viewBox="0 0 72 20"
                    fill="none"
                    aria-hidden="true"
                  >
                    <polyline
                      points={computeSparkPoints(n.cpuHist)}
                      stroke={n.cpu >= 74 ? "var(--amber)" : "var(--cobalt)"}
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      opacity="0.82"
                    />
                  </svg>
                  <div className="font-mono-num flex items-center gap-2.5 text-[11.5px] text-[var(--ink-secondary)]">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="text-[var(--ink-primary)]">↓ {n.rx.toFixed(1)}</span>
                      <span className="text-[var(--ink-muted)]">↑ {n.tx.toFixed(1)} MB/s</span>
                    </span>
                    <span title={t("vps.loadTitle")}>L {n.load[0].toFixed(2)}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="surface-card overflow-x-auto rounded-[14px]">
          <table className="w-full min-w-[820px] border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface-hover)] text-left text-[11.5px] font-medium text-[var(--ink-muted)]">
                <th className="px-4 py-3 font-medium">{t("vps.colNode")}</th>
                <th className="px-4 py-3 font-medium">{t("vps.colCpu")}</th>
                <th className="px-4 py-3 font-medium">{t("vps.colRam")}</th>
                <th className="px-4 py-3 font-medium">{t("vps.colBandwidth")}</th>
                <th className="px-4 py-3 font-medium">{t("vps.colQuota")}</th>
                <th className="px-4 py-3 font-medium">{t("vps.colUptime")}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((n) => {
                const q = computeNodeQuota(n);
                return (
                  <tr
                    key={n.id}
                    onClick={() => onSelectNode(n.id)}
                    className="cursor-pointer border-b border-[var(--border-subtle)] text-[13px] transition-colors last:border-b-0 hover:bg-[var(--bg-surface-hover)]"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--jade)]" />
                        <span className="font-mono-num rounded bg-[var(--bg-recessed)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--ink-secondary)]">
                          {n.iata}
                        </span>
                        <div>
                          <div className="font-medium text-[var(--ink-primary)]">{n.name}</div>
                          <div className="text-[11.5px] text-[var(--ink-muted)]">
                            {n.spec.split(" · ").slice(0, 2).join(" / ")} · {n.location}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex min-w-[96px] items-center gap-2">
                        <div className="h-1 flex-1 overflow-hidden rounded-full bg-[var(--bg-recessed)]">
                          <div
                            className="h-full rounded-full transition-[width] duration-500"
                            style={{
                              width: `${n.cpu.toFixed(1)}%`,
                              backgroundColor: meterColor(n.cpu, "var(--cobalt)"),
                            }}
                          />
                        </div>
                        <span className="font-mono-num w-8 text-right text-[12px]">
                          {n.cpu.toFixed(0)}%
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex min-w-[96px] items-center gap-2">
                        <div className="h-1 flex-1 overflow-hidden rounded-full bg-[var(--bg-recessed)]">
                          <div
                            className="h-full rounded-full transition-[width] duration-500"
                            style={{
                              width: `${n.ram.toFixed(1)}%`,
                              backgroundColor: meterColor(n.ram, "var(--ink-secondary)"),
                            }}
                          />
                        </div>
                        <span className="font-mono-num w-8 text-right text-[12px]">
                          {n.ram.toFixed(0)}%
                        </span>
                      </div>
                    </td>
                    <td className="font-mono-num px-4 py-3 text-[12px]">
                      <span>↓ {n.rx.toFixed(1)}</span>{" "}
                      <span className="text-[var(--ink-muted)]">/ ↑ {n.tx.toFixed(1)} MB/s</span>
                    </td>
                    <td className="min-w-[200px] px-4 py-3">
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <ModePill mode={n.billingMode} />
                        <span
                          className="font-mono-num text-[11.5px]"
                          style={{
                            color: q.severity !== "ok" ? "var(--amber)" : "var(--ink-primary)",
                          }}
                        >
                          {q.counted.toFixed(2)} / {n.quotaLimitTB.toFixed(1)} TB
                        </span>
                      </div>
                      <QuotaBar node={n} quota={q} size="sm" />
                    </td>
                    <td className="font-mono-num px-4 py-3 text-[12px] text-[var(--ink-secondary)]">
                      {n.uptime}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
