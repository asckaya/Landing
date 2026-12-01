import { Activity, ArrowUpDown, Server, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { TimeRange, VpsNode, WebService } from "../../shared/types";
import {
  computeNodeQuota,
  formatQuotaLimit,
  formatTraffic,
  RANGE_META,
  summarizeClusterSpecs,
} from "../utils/quota";
import { HiDPIChart } from "./HiDPIChart";

interface HeroHorizonProps {
  clockText: string;
  nodes: VpsNode[];
  services: WebService[];
  horizonCpu: number[];
  horizonLat: number[];
  range: TimeRange;
  onRangeChange: (r: TimeRange) => void;
  theme: "light" | "dark";
  onInspect: (type: "vps" | "web", id: string) => void;
}

const RANGES: TimeRange[] = ["1H", "24H", "7D", "30D"];

export function HeroHorizon({
  clockText,
  nodes,
  services,
  horizonCpu,
  horizonLat,
  range,
  onRangeChange,
  theme,
  onInspect,
}: HeroHorizonProps) {
  const { t } = useTranslation();
  const [hoverIdx, setHoverIdx] = useState(-1);

  const onlineNodes = nodes.filter((n) => n.online).length;
  const totalRx = nodes.reduce((s, n) => s + n.rx, 0);
  const totalTx = nodes.reduce((s, n) => s + n.tx, 0);
  const avgLoad = nodes.length > 0 ? nodes.reduce((s, n) => s + n.load[0], 0) / nodes.length : 0;
  const clusterSpecs = summarizeClusterSpecs(nodes);

  let totalCounted = 0;
  let totalLimit = 0;
  const quotaWarns: Array<{ node: VpsNode; pct: number; severity: "warn" | "crit" }> = [];
  for (const n of nodes) {
    const q = computeNodeQuota(n);
    totalCounted += q.counted;
    totalLimit += n.quotaLimitTB;
    if (q.severity !== "ok") {
      quotaWarns.push({ node: n, pct: q.pct, severity: q.severity });
    }
  }

  const downSvcs = services.filter((s) => s.status === "down");
  const slowSvcs = services.filter((s) => s.status === "warn");
  const warnSvcs = services.filter((s) => s.status !== "ok");
  const measuredLats = services
    .map((s) => s.latency)
    .filter((v) => v > 0)
    .sort((a, b) => a - b);
  const p50 = measuredLats[Math.floor((measuredLats.length - 1) * 0.5)] ?? 0;
  const p95 =
    measuredLats[
      Math.max(0, Math.min(measuredLats.length - 1, Math.ceil(measuredLats.length * 0.95) - 1))
    ] ?? p50;
  const avgUptime =
    services.length > 0
      ? (
          services.reduce((s, w) => s + w.uptime, 0) / services.length +
          RANGE_META[range].uptimeOffset
        ).toFixed(2)
      : "100.00";

  const totalAlerts = quotaWarns.length + warnSvcs.length;

  const hoverReadout =
    hoverIdx >= 0 && hoverIdx < horizonCpu.length
      ? `${
          horizonCpu.length - 1 - hoverIdx === 0
            ? t("hero.now")
            : `-${(horizonCpu.length - 1 - hoverIdx) * 2}s`
        } · CPU ${horizonCpu[hoverIdx].toFixed(1)}% · P50 ${horizonLat[hoverIdx].toFixed(0)} ms`
      : t("hero.hoverHint");

  return (
    <section aria-label={t("hero.aria")} className="surface-card overflow-hidden rounded-[18px]">
      <div className="grid grid-cols-1 items-center gap-5 p-5 sm:p-7 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,1.12fr)] lg:gap-7">
        <div>
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="font-mono-num text-[11px] tracking-[0.055em] text-[var(--ink-muted)] uppercase">
              {clockText}
            </div>
            <div className="inline-flex items-center rounded-[7px] bg-[var(--bg-recessed)] p-[2px] lg:hidden">
              {RANGES.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => onRangeChange(r)}
                  className={`font-mono-num h-[22px] rounded-[5px] px-2 text-[10.5px] font-medium ${
                    range === r
                      ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs"
                      : "text-[var(--ink-secondary)]"
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <h1 className="m-0 mb-2.5 text-[21px] font-semibold leading-[1.25] tracking-[-0.028em] text-[var(--ink-primary)] sm:text-[25px]">
            {totalAlerts > 0
              ? t("hero.headlineAlert", { count: totalAlerts })
              : t("hero.headlineOk")}
          </h1>

          {totalAlerts > 0 && (
            <div className="mb-2.5 flex flex-wrap items-center gap-2">
              {quotaWarns.slice(0, 2).map(({ node, pct, severity }) => (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => onInspect("vps", node.id)}
                  className="inline-flex h-[25px] items-center gap-1.5 rounded-full border border-[var(--amber-border)] bg-[var(--amber-soft)] px-2.5 text-[12px] font-medium text-[var(--amber)] transition-transform hover:-translate-y-px"
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{
                      backgroundColor: severity === "crit" ? "var(--carmine)" : "var(--amber)",
                    }}
                  />
                  <span>
                    {t("hero.quotaAlertTag", {
                      iata: node.iata,
                      mode: t(`billing.${node.billingMode}.short`),
                      pct: pct.toFixed(0),
                    })}
                  </span>
                  <span aria-hidden="true">→</span>
                </button>
              ))}
              {warnSvcs.slice(0, 1).map((svc) => (
                <button
                  key={svc.id}
                  type="button"
                  onClick={() => onInspect("web", svc.id)}
                  className="inline-flex h-[25px] items-center gap-1.5 rounded-full border border-[var(--amber-border)] bg-[var(--amber-soft)] px-2.5 text-[12px] font-medium text-[var(--amber)] transition-transform hover:-translate-y-px"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--amber)]" />
                  <span>
                    {svc.name.replace("事件中继", "中继")} · {svc.latency} ms
                  </span>
                  <span aria-hidden="true">→</span>
                </button>
              ))}
            </div>
          )}

          <p className="m-0 text-[13px] leading-[1.6] text-[var(--ink-secondary)] sm:text-[13.5px]">
            {t("hero.subtitle", { nodes: nodes.length, services: services.length })}
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[var(--ink-muted)]">
            <div className="flex items-center gap-3.5">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-[2px] w-3 rounded bg-[var(--cobalt)]" />
                <span>{t("hero.legendCpu")}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-[2px] w-3 rounded bg-[var(--jade)]" />
                <span>{t("hero.legendLat")}</span>
              </span>
            </div>
            <div className="font-mono-num text-[11px] text-[var(--ink-secondary)]">
              {hoverReadout}
            </div>
          </div>

          <HiDPIChart
            seriesA={horizonCpu}
            seriesB={horizonLat}
            colorAVar="--cobalt"
            colorBVar="--jade"
            fillLight="rgba(37, 88, 217, 0.12)"
            fillDark="rgba(82, 133, 246, 0.22)"
            theme={theme}
            height={110}
            dualScale
            unitA="%"
            unitB="ms"
            nowLabel={t("chartNow")}
            showAxes={false}
            onHoverChange={setHoverIdx}
          />
        </div>
      </div>
      <div className="grid grid-cols-2 border-t border-[var(--border-hairline)] bg-[var(--bg-surface-hover)] lg:grid-cols-4">
        <div className="border-r border-b border-[var(--border-hairline)] px-4 py-3.5 sm:px-6 sm:py-[18px] lg:border-b-0">
          <div className="mb-1.5 flex items-center justify-between text-[12px] text-[var(--ink-secondary)]">
            <span className="inline-flex items-center gap-1.5">
              <Server size={13} className="text-[var(--cobalt)]" />
              <span>{t("hero.statNodesTitle")}</span>
            </span>
            <span className="font-mono-num text-[var(--jade)]">
              {nodes.length > 0 ? `${Math.round((onlineNodes / nodes.length) * 100)}%` : "0%"}
            </span>
          </div>
          <div className="font-mono-num flex items-baseline gap-1.5 text-[18px] font-medium tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[20.5px]">
            <span>
              {onlineNodes} / {nodes.length}
            </span>
            <span className="font-sans text-[12px] font-normal text-[var(--ink-muted)]">
              {t("hero.statNodesUnit")}
            </span>
          </div>
          <div className="tabular-nums mt-1 text-[11.5px] text-[var(--ink-muted)] sm:text-[12px]">
            {t("hero.statNodesAvgLoad", {
              avg: avgLoad.toFixed(2),
              vcpu: clusterSpecs.vcpu,
              ram: clusterSpecs.ramGb,
            })}
          </div>
        </div>

        <div className="border-b border-[var(--border-hairline)] px-4 py-3.5 sm:px-6 sm:py-[18px] lg:border-r lg:border-b-0">
          <div className="mb-1.5 flex items-center justify-between text-[12px] text-[var(--ink-secondary)]">
            <span className="inline-flex items-center gap-1.5">
              <ArrowUpDown size={13} className="text-[var(--violet)]" />
              <span>{t("hero.statQuotaTitle")}</span>
            </span>
            <span
              className="font-mono-num"
              style={{ color: quotaWarns.length > 0 ? "var(--amber)" : "var(--jade)" }}
            >
              {quotaWarns.length > 0
                ? t("hero.statQuotaWarn", { count: quotaWarns.length })
                : t("hero.statQuotaOk")}
            </span>
          </div>
          <div className="font-mono-num flex items-baseline gap-1.5 text-[18px] font-medium tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[20.5px]">
            <span>{formatTraffic(totalCounted)}</span>
            <span className="font-sans text-[12px] font-normal text-[var(--ink-muted)]">
              / {formatQuotaLimit(totalLimit)}
            </span>
          </div>
          <div className="tabular-nums mt-1 text-[11.5px] text-[var(--ink-muted)] sm:text-[12px]">
            {t("hero.statQuotaLive", { rx: totalRx.toFixed(1), tx: totalTx.toFixed(1) })}
          </div>
        </div>

        <div className="border-r border-[var(--border-hairline)] px-4 py-3.5 sm:px-6 sm:py-[18px]">
          <div className="mb-1.5 flex items-center justify-between text-[12px] text-[var(--ink-secondary)]">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck size={13} className="text-[var(--jade)]" />
              <span>{t("hero.statUptimeTitle")}</span>
            </span>
            <span className="font-mono-num">{range}</span>
          </div>
          <div className="font-mono-num text-[18px] font-medium tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[20.5px]">
            {avgUptime}%
          </div>
          <div className="tabular-nums mt-1 text-[11.5px] text-[var(--ink-muted)] sm:text-[12px]">
            {t("hero.statUptimeDetail", {
              fast: services.length - warnSvcs.length,
              slow: slowSvcs.length,
              down: downSvcs.length,
            })}
          </div>
        </div>

        <div className="px-4 py-3.5 sm:px-6 sm:py-[18px]">
          <div className="mb-1.5 flex items-center justify-between text-[12px] text-[var(--ink-secondary)]">
            <span className="inline-flex items-center gap-1.5">
              <Activity size={13} className="text-[var(--amber)]" />
              <span>{t("hero.statLatencyTitle")}</span>
            </span>
            <span className="font-mono-num">P50</span>
          </div>
          <div className="font-mono-num flex items-baseline gap-1.5 text-[18px] font-medium tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[20.5px]">
            <span>{p50}</span>
            <span className="font-sans text-[12px] font-normal text-[var(--ink-muted)]">ms</span>
          </div>
          <div className="tabular-nums mt-1 text-[11.5px] text-[var(--ink-muted)] sm:text-[12px]">
            {t("hero.statLatencyDetail", { p95, count: services.length })}
          </div>
        </div>
      </div>
    </section>
  );
}
