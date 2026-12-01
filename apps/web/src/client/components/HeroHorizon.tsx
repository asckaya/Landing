import NumberFlow from "@number-flow/react";
import {
  Activity,
  AlertTriangle,
  ArrowUpDown,
  ArrowUpRight,
  Clock,
  Crosshair,
  OctagonAlert,
  Server,
  ShieldCheck,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { TimeRange, VpsNode, WebService } from "../../shared/types";
import {
  computeNodeQuota,
  formatQuotaLimit,
  RANGE_META,
  summarizeClusterSpecs,
} from "../utils/quota";
import { HiDPIChart } from "./HiDPIChart";
import { AnimatedTraffic, SPRING_SNAPPY, SpotlightCard } from "./MotionPrimitives";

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
  const avgUptimeNum =
    services.length > 0
      ? Number(
          (
            services.reduce((s, w) => s + w.uptime, 0) / services.length +
            RANGE_META[range].uptimeOffset
          ).toFixed(2),
        )
      : 100;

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
    <SpotlightCard className="rounded-[26px]">
      <div className="relative grid grid-cols-1 items-center gap-5 p-5 sm:p-7 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,1.12fr)] lg:gap-7">
        <div aria-hidden="true" className="hero-mesh pointer-events-none absolute inset-0" />
        <div className="relative z-10">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="font-mono-num inline-flex items-center gap-1.5 text-[11px] tracking-[0.055em] text-[var(--ink-muted)] uppercase">
              <Clock size={11.5} className="shrink-0 opacity-75" />
              <span>{clockText}</span>
            </div>
            <div className="inline-flex items-center rounded-full bg-[var(--bg-recessed)] p-[2.5px] lg:hidden">
              {RANGES.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => onRangeChange(r)}
                  className={`font-mono-num relative h-[22px] rounded-full px-2.5 text-[10.5px] font-medium ${
                    range === r ? "text-[var(--ink-primary)]" : "text-[var(--ink-secondary)]"
                  }`}
                >
                  {range === r && (
                    <motion.span
                      layoutId="hero-range-mobile"
                      transition={SPRING_SNAPPY}
                      className="liquid-glass-lens absolute inset-0 rounded-full"
                    />
                  )}
                  <span className="relative z-10">{r}</span>
                </button>
              ))}
            </div>
          </div>

          <h1 className="m-0 mb-2.5 text-[20px] font-semibold leading-[1.25] tracking-[-0.028em] text-[var(--ink-primary)] sm:text-[25px]">
            {totalAlerts > 0
              ? t("hero.headlineAlert", { count: totalAlerts })
              : t("hero.headlineOk")}
          </h1>

          <AnimatePresence initial={false}>
            {totalAlerts > 0 && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="mb-2.5 flex flex-wrap items-center gap-2 overflow-hidden"
              >
                {quotaWarns.slice(0, 2).map(({ node, pct, severity }) => (
                  <motion.button
                    key={node.id}
                    type="button"
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => onInspect("vps", node.id)}
                    className={`inline-flex h-[26px] items-center gap-1.5 rounded-full border px-2.5 text-[11.5px] font-medium sm:text-[12px] ${
                      severity === "crit"
                        ? "border-[var(--carmine-border)] bg-[var(--carmine-soft)] text-[var(--carmine)]"
                        : "border-[var(--amber-border)] bg-[var(--amber-soft)] text-[var(--amber)]"
                    }`}
                  >
                    {severity === "crit" ? (
                      <OctagonAlert size={12} strokeWidth={2} className="shrink-0" />
                    ) : (
                      <AlertTriangle size={12} strokeWidth={2} className="shrink-0" />
                    )}
                    <span>
                      {t("hero.quotaAlertTag", {
                        iata: node.iata,
                        mode: t(`billing.${node.billingMode}.short`),
                        pct: pct.toFixed(0),
                      })}
                    </span>
                    <ArrowUpRight size={12} className="shrink-0 opacity-75" />
                  </motion.button>
                ))}
                {warnSvcs.slice(0, 1).map((svc) => (
                  <motion.button
                    key={svc.id}
                    type="button"
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => onInspect("web", svc.id)}
                    className="inline-flex h-[26px] items-center gap-1.5 rounded-full border border-[var(--amber-border)] bg-[var(--amber-soft)] px-2.5 text-[11.5px] font-medium text-[var(--amber)] sm:text-[12px]"
                  >
                    <AlertTriangle size={12} strokeWidth={2} className="shrink-0" />
                    <span>
                      {svc.name.replace("事件中继", "中继")} · {svc.latency} ms
                    </span>
                    <ArrowUpRight size={12} className="shrink-0 opacity-75" />
                  </motion.button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>

          <p className="m-0 text-[13px] leading-[1.6] text-[var(--ink-secondary)] sm:text-[13.5px]">
            {t("hero.subtitle", { nodes: nodes.length, services: services.length })}
          </p>
        </div>
        <div className="relative z-10 flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[var(--ink-muted)]">
            <div className="flex items-center gap-3.5">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-[2.5px] w-3 rounded-full bg-[var(--cobalt)]" />
                <span>{t("hero.legendCpu")}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-[2.5px] w-3 rounded-full bg-[var(--jade)]" />
                <span>{t("hero.legendLat")}</span>
              </span>
            </div>
            <div className="font-mono-num inline-flex items-center gap-1.5 text-[11px] text-[var(--ink-secondary)]">
              <Crosshair size={11.5} className="shrink-0 opacity-65" />
              <span>{hoverReadout}</span>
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
        <div className="min-w-0 border-r border-b border-[var(--border-hairline)] px-3.5 py-3.5 sm:px-6 sm:py-[18px] lg:border-b-0">
          <div className="mb-2 flex items-center justify-between gap-1.5 text-[12px] text-[var(--ink-secondary)]">
            <span className="inline-flex min-w-0 items-center gap-2">
              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[var(--cobalt-border)] bg-[var(--cobalt-soft)] text-[var(--cobalt)]">
                <Server size={12} strokeWidth={2} />
              </span>
              <span className="truncate">{t("hero.statNodesTitle")}</span>
            </span>
            <span className="font-mono-num shrink-0 text-[11.5px] text-[var(--jade)]">
              {nodes.length > 0 ? `${Math.round((onlineNodes / nodes.length) * 100)}%` : "0%"}
            </span>
          </div>
          <div className="font-mono-num flex flex-wrap items-baseline gap-1.5 text-[18px] font-medium tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[20.5px]">
            <span className="inline-flex items-baseline gap-1">
              <NumberFlow value={onlineNodes} />
              <span className="text-[var(--ink-muted)]">/</span>
              <NumberFlow value={nodes.length} />
            </span>
            <span className="font-sans text-[12px] font-normal text-[var(--ink-muted)]">
              {t("hero.statNodesUnit")}
            </span>
          </div>
          <div className="tabular-nums mt-1 text-[10.5px] leading-snug text-[var(--ink-muted)] sm:text-[12px]">
            {t("hero.statNodesAvgLoad", {
              avg: avgLoad.toFixed(2),
              vcpu: clusterSpecs.vcpu,
              ram: clusterSpecs.ramGb,
            })}
          </div>
        </div>

        <div className="min-w-0 border-b border-[var(--border-hairline)] px-3.5 py-3.5 sm:px-6 sm:py-[18px] lg:border-r lg:border-b-0">
          <div className="mb-2 flex items-center justify-between gap-1.5 text-[12px] text-[var(--ink-secondary)]">
            <span className="inline-flex min-w-0 items-center gap-2">
              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[var(--violet-border)] bg-[var(--violet-soft)] text-[var(--violet)]">
                <ArrowUpDown size={12} strokeWidth={2} />
              </span>
              <span className="truncate">{t("hero.statQuotaTitle")}</span>
            </span>
            <span
              className="font-mono-num shrink-0 text-[11.5px]"
              style={{ color: quotaWarns.length > 0 ? "var(--amber)" : "var(--jade)" }}
            >
              {quotaWarns.length > 0
                ? t("hero.statQuotaWarn", { count: quotaWarns.length })
                : t("hero.statQuotaOk")}
            </span>
          </div>
          <div className="font-mono-num flex flex-wrap items-baseline gap-1.5 text-[18px] font-medium tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[20.5px]">
            <AnimatedTraffic tb={totalCounted} />
            <span className="font-sans text-[12px] font-normal text-[var(--ink-muted)]">
              / {formatQuotaLimit(totalLimit)}
            </span>
          </div>
          <div className="tabular-nums mt-1 text-[10.5px] leading-snug text-[var(--ink-muted)] sm:text-[12px]">
            {t("hero.statQuotaLive", { rx: totalRx.toFixed(1), tx: totalTx.toFixed(1) })}
          </div>
        </div>

        <div className="min-w-0 border-r border-[var(--border-hairline)] px-3.5 py-3.5 sm:px-6 sm:py-[18px]">
          <div className="mb-2 flex items-center justify-between gap-1.5 text-[12px] text-[var(--ink-secondary)]">
            <span className="inline-flex min-w-0 items-center gap-2">
              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[var(--jade-border)] bg-[var(--jade-soft)] text-[var(--jade)]">
                <ShieldCheck size={12} strokeWidth={2} />
              </span>
              <span className="truncate">{t("hero.statUptimeTitle")}</span>
            </span>
            <span className="font-mono-num shrink-0 text-[11.5px]">{range}</span>
          </div>
          <div className="font-mono-num inline-flex items-baseline text-[18px] font-medium tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[20.5px]">
            <NumberFlow
              value={avgUptimeNum}
              format={{ minimumFractionDigits: 2, maximumFractionDigits: 2 }}
              suffix="%"
            />
          </div>
          <div className="tabular-nums mt-1 text-[10.5px] leading-snug text-[var(--ink-muted)] sm:text-[12px]">
            {t("hero.statUptimeDetail", {
              fast: services.length - warnSvcs.length,
              slow: slowSvcs.length,
              down: downSvcs.length,
            })}
          </div>
        </div>

        <div className="min-w-0 px-3.5 py-3.5 sm:px-6 sm:py-[18px]">
          <div className="mb-2 flex items-center justify-between gap-1.5 text-[12px] text-[var(--ink-secondary)]">
            <span className="inline-flex min-w-0 items-center gap-2">
              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[var(--amber-border)] bg-[var(--amber-soft)] text-[var(--amber)]">
                <Activity size={12} strokeWidth={2} />
              </span>
              <span className="truncate">{t("hero.statLatencyTitle")}</span>
            </span>
            <span className="font-mono-num shrink-0 text-[11.5px]">P50</span>
          </div>
          <div className="font-mono-num flex items-baseline gap-1.5 text-[18px] font-medium tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[20.5px]">
            <NumberFlow value={p50} />
            <span className="font-sans text-[12px] font-normal text-[var(--ink-muted)]">ms</span>
          </div>
          <div className="tabular-nums mt-1 text-[10.5px] leading-snug text-[var(--ink-muted)] sm:text-[12px]">
            {t("hero.statLatencyDetail", { p95, count: services.length })}
          </div>
        </div>
      </div>
    </SpotlightCard>
  );
}
