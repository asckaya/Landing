import {
  Activity,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Box,
  Copy,
  Cpu,
  Gauge,
  HardDrive,
  Layers,
  Lock,
  MapPin,
  MemoryStick,
  ShieldCheck,
  Trash2,
  TrendingUp,
  X,
  Zap,
} from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { BillingMode, TimeRange, VpsNode, WebService } from "../../shared/types";
import { computeNodeQuota, formatQuotaLimit, formatTraffic, RANGE_META } from "../utils/quota";
import { HiDPIChart } from "./HiDPIChart";
import { SPRING_SNAPPY } from "./MotionPrimitives";
import { OsBadge, RegionBadge, ServiceFavicon } from "./NodeEmblems";
import { QuotaBar } from "./QuotaBar";

interface InspectorDrawerProps {
  target: { type: "vps" | "web"; id: string } | null;
  nodes: VpsNode[];
  services: WebService[];
  range: TimeRange;
  theme: "light" | "dark";
  isAdmin: boolean;
  onClose: () => void;
  onCopy: (text: string, label: string) => void;
  onUpdateNodeQuota: (
    nodeId: string,
    patch: { billingMode?: BillingMode; alertThreshold?: number },
  ) => void;
  onDeleteNode: (nodeId: string, nodeName: string) => void;
  onDeleteService: (serviceId: string, serviceName: string) => void;
}

export function InspectorDrawer({
  target,
  nodes,
  services,
  range,
  theme,
  isAdmin,
  onClose,
  onCopy,
  onUpdateNodeQuota,
  onDeleteNode,
  onDeleteService,
}: InspectorDrawerProps) {
  const { t } = useTranslation();
  const targetKey = target ? `${target.type}:${target.id}` : "";
  const [confirmDeleteKey, setConfirmDeleteKey] = useState("");
  const [hoverState, setHoverState] = useState<{ key: string; a: number; b: number }>({
    key: "",
    a: -1,
    b: -1,
  });
  const chartAHover = hoverState.key === targetKey ? hoverState.a : -1;
  const chartBHover = hoverState.key === targetKey ? hoverState.b : -1;
  const setChartAHover = (idx: number) =>
    setHoverState((prev) => ({ key: targetKey, a: idx, b: prev.key === targetKey ? prev.b : -1 }));
  const setChartBHover = (idx: number) =>
    setHoverState((prev) => ({ key: targetKey, a: prev.key === targetKey ? prev.a : -1, b: idx }));

  useEffect(() => {
    if (!target) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [target, onClose]);

  const node = target?.type === "vps" ? nodes.find((n) => n.id === target.id) : undefined;
  const svc = target?.type === "web" ? services.find((s) => s.id === target.id) : undefined;
  const open = Boolean(node || svc);
  const { startLabel, midLabel } = RANGE_META[range];

  return (
    <>
      <div
        aria-hidden={!open}
        onClick={onClose}
        className={`fixed inset-0 z-50 backdrop-blur-[4px] transition-opacity duration-200 ${
          open ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"
        }`}
        style={{
          backgroundColor: theme === "dark" ? "rgba(0, 0, 0, 0.56)" : "rgba(14, 19, 24, 0.28)",
        }}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-hidden={!open}
        className={`liquid-glass-modal fixed z-50 flex flex-col transition-transform duration-[340ms] ease-[cubic-bezier(0.22,1,0.36,1)]
          inset-x-0 bottom-0 max-h-[88dvh] rounded-t-[28px]
          md:inset-y-3 md:right-3 md:left-auto md:max-h-none md:w-[480px] md:rounded-[28px] lg:w-[540px]
          ${
            open
              ? "translate-y-0 md:translate-x-0"
              : "translate-y-full md:translate-y-0 md:translate-x-[calc(100%+24px)]"
          }`}
        style={{ boxShadow: "var(--shadow-drawer)" }}
      >
        <div className="flex justify-center pt-2.5 pb-1 md:hidden">
          <span className="h-1 w-9 rounded-full bg-[var(--border-strong)]" />
        </div>

        {node &&
          (() => {
            const q = computeNodeQuota(node);
            const metaA =
              chartAHover >= 0 && chartAHover < node.cpuHist.length
                ? t("drawer.cpuRamHover", {
                    cpu: node.cpuHist[chartAHover].toFixed(1),
                    ram: node.ramHist[chartAHover].toFixed(1),
                  })
                : t("drawer.cpuRamLegend", { range });
            const metaB =
              chartBHover >= 0 && chartBHover < node.rxHist.length
                ? t("drawer.netHover", {
                    rx: node.rxHist[chartBHover].toFixed(1),
                    tx: node.txHist[chartBHover].toFixed(1),
                  })
                : t("drawer.netLegend");

            return (
              <>
                <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[var(--border-hairline)] px-5 py-4 sm:px-6">
                  <div>
                    <h3 className="m-0 flex flex-wrap items-center gap-2 text-[17px] font-semibold tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[18px]">
                      <RegionBadge iata={node.iata} location={node.location} size="sm" />
                      <span>{node.name}</span>
                      <OsBadge os={node.os} arch={node.arch} />
                    </h3>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[12px] text-[var(--ink-secondary)]">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-1.5 w-1.5 rounded-full bg-[var(--jade)]" />
                        {t("drawer.onlineLabel", {
                          location: node.location,
                          uptime: node.uptime,
                        })}
                      </span>
                      {node.ip && (
                        <button
                          type="button"
                          onClick={() => onCopy(node.ip, t("drawer.copyIpLabel"))}
                          className="font-mono-num inline-flex items-center gap-1 rounded-full bg-[var(--bg-recessed)] px-2.5 py-0.5 text-[11.5px] text-[var(--ink-secondary)] transition-colors hover:bg-[var(--border-hairline)] hover:text-[var(--ink-primary)]"
                        >
                          <span>{node.ip}</span>
                          <Copy size={11} />
                        </button>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label={t("drawer.closeAria")}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--bg-recessed)] text-[var(--ink-secondary)] transition-colors hover:bg-[var(--border-hairline)] hover:text-[var(--ink-primary)]"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="safe-pb flex flex-1 flex-col gap-5 overflow-y-auto px-4 py-5 sm:gap-6 sm:px-6">
                  <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
                    <div className="min-w-0 rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-surface-hover)] px-2.5 py-3 sm:px-3.5">
                      <div className="mb-1 flex items-center gap-1.5 text-[11px] text-[var(--ink-muted)] sm:text-[11.5px]">
                        <Cpu size={12} className="shrink-0 text-[var(--cobalt)]" />
                        <span className="truncate">{t("drawer.cpuUsage")}</span>
                      </div>
                      <div className="font-mono-num text-[15px] font-semibold text-[var(--ink-primary)] sm:text-[17px]">
                        {node.cpu.toFixed(1)}%
                      </div>
                    </div>
                    <div className="min-w-0 rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-surface-hover)] px-2.5 py-3 sm:px-3.5">
                      <div className="mb-1 flex items-center gap-1.5 text-[11px] text-[var(--ink-muted)] sm:text-[11.5px]">
                        <MemoryStick size={12} className="shrink-0 text-[var(--violet)]" />
                        <span className="truncate">{t("drawer.ramUsage")}</span>
                      </div>
                      <div className="font-mono-num text-[15px] font-semibold text-[var(--ink-primary)] sm:text-[17px]">
                        {node.ram.toFixed(1)}%
                      </div>
                    </div>
                    <div className="min-w-0 rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-surface-hover)] px-2.5 py-3 sm:px-3.5">
                      <div className="mb-1 flex items-center gap-1.5 text-[11px] text-[var(--ink-muted)] sm:text-[11.5px]">
                        <Gauge size={12} className="shrink-0 text-[var(--jade)]" />
                        <span className="truncate">{t("drawer.loadAvg")}</span>
                      </div>
                      <div className="font-mono-num truncate pt-0.5 text-[12px] font-semibold text-[var(--ink-primary)] sm:text-[14.5px]">
                        {node.load.map((v) => v.toFixed(2)).join(" ")}
                      </div>
                    </div>
                  </div>
                  <div>
                    <div className="mb-2.5 flex items-center justify-between gap-2 text-[12.5px] font-semibold text-[var(--ink-primary)]">
                      <span className="inline-flex items-center gap-1.5">
                        <Gauge size={13.5} className="text-[var(--violet)]" />
                        <span>{t("drawer.quotaSection")}</span>
                      </span>
                      <span className="font-mono-num text-[11px] font-normal text-[var(--ink-muted)]">
                        {t("quota.resetCycle", { day: node.resetDay, left: q.daysLeft })}
                      </span>
                    </div>
                    <div className="flex flex-col gap-3.5 rounded-[18px] border border-[var(--border-subtle)] bg-[var(--bg-surface-hover)] p-3.5 sm:p-4">
                      <div
                        role="group"
                        aria-label={t("drawer.quotaModeAria")}
                        className="grid grid-cols-3 gap-1 rounded-full bg-[var(--bg-recessed)] p-[3px]"
                      >
                        {(
                          [
                            ["both", t("drawer.modeBtnBoth"), ArrowUpDown],
                            ["out", t("drawer.modeBtnOut"), ArrowUp],
                            ["in", t("drawer.modeBtnIn"), ArrowDown],
                          ] as const
                        ).map(([modeKey, label, ModeIcon]) => {
                          const active = node.billingMode === modeKey;
                          return (
                            <button
                              key={modeKey}
                              type="button"
                              onClick={() => onUpdateNodeQuota(node.id, { billingMode: modeKey })}
                              className={`relative inline-flex h-[30px] items-center justify-center gap-1 rounded-full px-1.5 text-[11px] font-medium transition-colors sm:text-[12px] ${
                                active
                                  ? "text-[var(--ink-primary)]"
                                  : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                              }`}
                            >
                              {active && (
                                <motion.span
                                  layoutId="drawer-billing-mode"
                                  transition={SPRING_SNAPPY}
                                  className="liquid-glass-lens absolute inset-0 rounded-full"
                                />
                              )}
                              <ModeIcon
                                size={11.5}
                                strokeWidth={2}
                                className={`relative z-10 shrink-0 ${
                                  active ? "text-[var(--cobalt)]" : "opacity-70"
                                }`}
                              />
                              <span className="relative z-10 truncate">{label}</span>
                            </button>
                          );
                        })}
                      </div>

                      <div>
                        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                          <span className="text-[12px] text-[var(--ink-secondary)]">
                            {t(`billing.${node.billingMode}.desc`)}
                          </span>
                          <span
                            className="font-mono-num text-[13px] font-semibold"
                            style={{
                              color:
                                q.severity === "crit"
                                  ? "var(--carmine)"
                                  : q.severity === "warn"
                                    ? "var(--amber)"
                                    : "var(--ink-primary)",
                            }}
                          >
                            {formatTraffic(q.counted)} / {formatQuotaLimit(node.quotaLimitTB)} (
                            {q.pct.toFixed(1)}%)
                          </span>
                        </div>
                        <QuotaBar node={node} quota={q} size="lg" />
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <div
                          className={`rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 ${
                            node.billingMode === "out" ? "opacity-55" : ""
                          }`}
                        >
                          <div className="mb-0.5 flex items-center justify-between text-[11px] text-[var(--ink-muted)]">
                            <span>{t("drawer.rxLabel")}</span>
                            <span>
                              {t(
                                node.billingMode === "out"
                                  ? "drawer.exemptTag"
                                  : "drawer.countedTag",
                              )}
                            </span>
                          </div>
                          <div className="font-mono-num text-[13px] font-semibold text-[var(--ink-primary)]">
                            {formatTraffic(node.rxUsedTB)}
                          </div>
                        </div>

                        <div
                          className={`rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 ${
                            node.billingMode === "in" ? "opacity-55" : ""
                          }`}
                        >
                          <div className="mb-0.5 flex items-center justify-between text-[11px] text-[var(--ink-muted)]">
                            <span>{t("drawer.txLabel")}</span>
                            <span>
                              {t(
                                node.billingMode === "in"
                                  ? "drawer.exemptTag"
                                  : "drawer.countedTag",
                              )}
                            </span>
                          </div>
                          <div className="font-mono-num text-[13px] font-semibold text-[var(--ink-primary)]">
                            {formatTraffic(node.txUsedTB)}
                          </div>
                        </div>

                        <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2">
                          <div className="mb-0.5 flex items-center justify-between text-[11px] text-[var(--ink-muted)]">
                            <span>{t("drawer.projectedMonth")}</span>
                            <span>
                              {t(
                                q.projectedPct >= 100
                                  ? "drawer.projectedOver"
                                  : "drawer.projectedSafe",
                              )}
                            </span>
                          </div>
                          <div
                            className="font-mono-num text-[13px] font-semibold"
                            style={{
                              color: q.projectedPct >= 100 ? "var(--amber)" : "var(--ink-primary)",
                            }}
                          >
                            {q.projectedTB.toFixed(2)} TB
                          </div>
                        </div>
                      </div>

                      <label className="flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-2.5 text-[12px] text-[var(--ink-secondary)]">
                        <span>{t("drawer.thresholdSlider")}</span>
                        <input
                          type="range"
                          min={60}
                          max={95}
                          step={5}
                          value={node.alertThreshold}
                          onChange={(e) =>
                            onUpdateNodeQuota(node.id, { alertThreshold: Number(e.target.value) })
                          }
                          className="flex-1 cursor-pointer accent-[var(--cobalt)]"
                        />
                        <span className="font-mono-num w-9 text-right text-[var(--ink-primary)]">
                          {node.alertThreshold}%
                        </span>
                      </label>
                    </div>
                  </div>
                  <div>
                    <div className="mb-2 flex items-center justify-between text-[12.5px] font-semibold text-[var(--ink-primary)]">
                      <span className="inline-flex items-center gap-1.5">
                        <Activity size={13.5} className="text-[var(--cobalt)]" />
                        <span>{t("drawer.cpuRamChart")}</span>
                      </span>
                      <span className="font-mono-num text-[11px] font-normal text-[var(--ink-muted)]">
                        {metaA}
                      </span>
                    </div>
                    <HiDPIChart
                      seriesA={node.cpuHist}
                      seriesB={node.ramHist}
                      colorAVar="--cobalt"
                      colorBVar="--ink-secondary"
                      fillLight="rgba(37, 88, 217, 0.12)"
                      fillDark="rgba(82, 133, 246, 0.22)"
                      theme={theme}
                      unit="%"
                      fixedMax={100}
                      startLabel={startLabel}
                      midLabel={midLabel}
                      nowLabel={t("chartNow")}
                      onHoverChange={setChartAHover}
                    />
                  </div>

                  <div>
                    <div className="mb-2 flex items-center justify-between text-[12.5px] font-semibold text-[var(--ink-primary)]">
                      <span className="inline-flex items-center gap-1.5">
                        <ArrowUpDown size={13.5} className="text-[var(--jade)]" />
                        <span>{t("drawer.netChart")}</span>
                      </span>
                      <span className="font-mono-num text-[11px] font-normal text-[var(--ink-muted)]">
                        {metaB}
                      </span>
                    </div>
                    <HiDPIChart
                      seriesA={node.rxHist}
                      seriesB={node.txHist}
                      colorAVar="--jade"
                      colorBVar="--violet"
                      fillLight="rgba(12, 142, 100, 0.11)"
                      fillDark="rgba(36, 183, 132, 0.20)"
                      theme={theme}
                      startLabel={startLabel}
                      midLabel={midLabel}
                      nowLabel={t("chartNow")}
                      onHoverChange={setChartBHover}
                    />
                  </div>
                  <div>
                    <div className="mb-2 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--ink-primary)]">
                      <HardDrive size={13.5} className="text-[var(--ink-secondary)]" />
                      <span>{t("drawer.hardwareSection")}</span>
                    </div>
                    <div className="grid grid-cols-1 gap-px overflow-hidden rounded-[16px] border border-[var(--border-subtle)] bg-[var(--border-subtle)] sm:grid-cols-2">
                      {[
                        [t("drawer.hwSpec"), node.spec],
                        [t("drawer.hwOs"), node.os],
                        [t("drawer.hwKernel"), node.kernel],
                        [t("drawer.hwArch"), node.arch],
                      ].map(([k, v]) => (
                        <div
                          key={k}
                          className="flex flex-col gap-0.5 bg-[var(--bg-surface)] px-3.5 py-2.5"
                        >
                          <span className="text-[11px] text-[var(--ink-muted)]">{k}</span>
                          <span className="font-mono-num text-[12.5px] text-[var(--ink-primary)]">
                            {v}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                  {node.containers.length > 0 && (
                    <div>
                      <div className="mb-2 flex items-center justify-between text-[12.5px] font-semibold text-[var(--ink-primary)]">
                        <span className="inline-flex items-center gap-1.5">
                          <Box size={13.5} className="text-[var(--cobalt)]" />
                          <span>{t("drawer.containersSection")}</span>
                        </span>
                        <span className="font-mono-num text-[11px] font-normal text-[var(--ink-muted)]">
                          {t("drawer.containersRunning", { count: node.containers.length })}
                        </span>
                      </div>
                      <div className="overflow-hidden rounded-[16px] border border-[var(--border-subtle)]">
                        {node.containers.map((c) => (
                          <div
                            key={c.name}
                            className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-[12.5px] last:border-b-0"
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <span
                                className="h-1.5 w-1.5 shrink-0 rounded-full"
                                style={{
                                  backgroundColor:
                                    c.status === "warn" ? "var(--amber)" : "var(--jade)",
                                }}
                              />
                              <Box size={12.5} className="shrink-0 text-[var(--ink-muted)]" />
                              <span className="font-mono-num truncate text-[var(--ink-primary)]">
                                {c.name}
                              </span>
                            </div>
                            <div className="font-mono-num flex shrink-0 items-center gap-3 text-[12px] text-[var(--ink-secondary)]">
                              <span>CPU {c.cpu}</span>
                              <span>MEM {c.mem}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {isAdmin && (
                    <div className="border-t border-[var(--border-subtle)] pt-3">
                      <button
                        type="button"
                        onClick={() => {
                          if (confirmDeleteKey === targetKey) {
                            setConfirmDeleteKey("");
                            onDeleteNode(node.id, node.name);
                          } else {
                            setConfirmDeleteKey(targetKey);
                          }
                        }}
                        className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-full border border-[var(--carmine)]/30 bg-[var(--carmine)]/8 text-[12.5px] font-medium text-[var(--carmine)] transition-colors hover:bg-[var(--carmine)]/15"
                      >
                        <Trash2 size={14} />
                        <span>
                          {t(
                            confirmDeleteKey === targetKey
                              ? "drawer.confirmDelete"
                              : "drawer.deleteNode",
                          )}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              </>
            );
          })()}

        {svc &&
          (() => {
            const wf = svc.waterfall;
            const totalWf = Math.max(1, wf.dns + wf.tcp + wf.tls + wf.ttfb + wf.transfer);
            const metaW =
              chartAHover >= 0 && chartAHover < svc.p50Hist.length
                ? `P50 ${svc.p50Hist[chartAHover].toFixed(0)} ms · P95 ${svc.p95Hist[chartAHover].toFixed(0)} ms`
                : t("drawer.latencyLegend", { range });

            return (
              <>
                <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[var(--border-hairline)] px-4 py-4 sm:px-6">
                  <div className="flex min-w-0 items-center gap-3">
                    <ServiceFavicon
                      url={svc.url}
                      proto={svc.proto}
                      category={svc.category}
                      status={svc.status}
                    />
                    <div className="min-w-0">
                      <h3 className="m-0 truncate text-[17px] font-semibold tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[18px]">
                        {svc.name}
                      </h3>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-[var(--ink-secondary)]">
                        <span className="font-mono-num rounded-full bg-[var(--bg-recessed)] px-2 py-0.5 text-[10.5px]">
                          {svc.proto} · {svc.httpCode}
                        </span>
                        <button
                          type="button"
                          onClick={() => onCopy(svc.url, t("drawer.copyEndpointLabel"))}
                          className="font-mono-num inline-flex items-center gap-1 rounded-full bg-[var(--bg-recessed)] px-2.5 py-0.5 text-[11.5px] text-[var(--ink-secondary)] transition-colors hover:bg-[var(--border-hairline)] hover:text-[var(--ink-primary)]"
                        >
                          <span className="max-w-[180px] truncate sm:max-w-none">
                            {svc.shortUrl}
                          </span>
                          <Copy size={11} className="shrink-0" />
                        </button>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label={t("drawer.closeAria")}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--bg-recessed)] text-[var(--ink-secondary)] transition-colors hover:bg-[var(--border-hairline)] hover:text-[var(--ink-primary)]"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="safe-pb flex flex-1 flex-col gap-5 overflow-y-auto px-4 py-5 sm:gap-6 sm:px-6">
                  <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
                    <div className="min-w-0 rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-surface-hover)] px-2.5 py-3 sm:px-3.5">
                      <div className="mb-1 flex items-center gap-1.5 text-[11px] text-[var(--ink-muted)] sm:text-[11.5px]">
                        <Zap size={12} className="shrink-0 text-[var(--amber)]" />
                        <span className="truncate">{t("drawer.currentLatency")}</span>
                      </div>
                      <div
                        className="font-mono-num text-[15px] font-semibold sm:text-[17px]"
                        style={{
                          color: svc.status === "warn" ? "var(--amber)" : "var(--ink-primary)",
                        }}
                      >
                        {svc.latency} ms
                      </div>
                    </div>
                    <div className="min-w-0 rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-surface-hover)] px-2.5 py-3 sm:px-3.5">
                      <div className="mb-1 flex items-center gap-1.5 text-[11px] text-[var(--ink-muted)] sm:text-[11.5px]">
                        <ShieldCheck size={12} className="shrink-0 text-[var(--jade)]" />
                        <span className="truncate">{t("drawer.uptime30d")}</span>
                      </div>
                      <div className="font-mono-num text-[15px] font-semibold text-[var(--ink-primary)] sm:text-[17px]">
                        {svc.uptime.toFixed(2)}%
                      </div>
                    </div>
                    <div className="min-w-0 rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-surface-hover)] px-2.5 py-3 sm:px-3.5">
                      <div className="mb-1 flex items-center gap-1.5 text-[11px] text-[var(--ink-muted)] sm:text-[11.5px]">
                        <Lock size={12} className="shrink-0 text-[var(--cobalt)]" />
                        <span className="truncate">{t("drawer.tlsRemaining")}</span>
                      </div>
                      <div
                        className="font-mono-num text-[15px] font-semibold sm:text-[17px]"
                        style={{ color: svc.tlsDays <= 21 ? "var(--amber)" : "var(--jade)" }}
                      >
                        {t("drawer.daysUnit", { days: svc.tlsDays })}
                      </div>
                    </div>
                  </div>
                  <div>
                    <div className="mb-2 flex items-center justify-between text-[12.5px] font-semibold text-[var(--ink-primary)]">
                      <span className="inline-flex items-center gap-1.5">
                        <Layers size={13.5} className="text-[var(--violet)]" />
                        <span>{t("drawer.waterfallSection")}</span>
                      </span>
                      <span className="font-mono-num text-[11px] font-normal text-[var(--ink-muted)]">
                        {t("drawer.waterfallTotal", { ms: totalWf })}
                      </span>
                    </div>
                    <div className="mb-3 flex h-2.5 gap-0.5 overflow-hidden rounded-full">
                      <div
                        style={{
                          width: `${(wf.dns / totalWf) * 100}%`,
                          backgroundColor: "var(--ink-muted)",
                        }}
                        className="h-full rounded-[3px]"
                      />
                      <div
                        style={{
                          width: `${(wf.tcp / totalWf) * 100}%`,
                          backgroundColor: "var(--cobalt)",
                        }}
                        className="h-full rounded-[3px]"
                      />
                      <div
                        style={{
                          width: `${(wf.tls / totalWf) * 100}%`,
                          backgroundColor: "var(--violet)",
                        }}
                        className="h-full rounded-[3px]"
                      />
                      <div
                        style={{
                          width: `${(wf.ttfb / totalWf) * 100}%`,
                          backgroundColor: svc.status === "warn" ? "var(--amber)" : "var(--jade)",
                        }}
                        className="h-full rounded-[3px]"
                      />
                      <div
                        style={{
                          width: `${Math.max(2, (wf.transfer / totalWf) * 100)}%`,
                          backgroundColor: "var(--ink-secondary)",
                        }}
                        className="h-full rounded-[3px]"
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                      {[
                        ["DNS", wf.dns, "var(--ink-muted)"],
                        ["TCP", wf.tcp, "var(--cobalt)"],
                        ["TLS", wf.tls, "var(--violet)"],
                        ["TTFB", wf.ttfb, svc.status === "warn" ? "var(--amber)" : "var(--jade)"],
                        [t("drawer.wfTransfer"), wf.transfer, "var(--ink-secondary)"],
                      ].map(([name, val, col]) => (
                        <div
                          key={String(name)}
                          className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface-hover)] px-2.5 py-2"
                        >
                          <div className="mb-0.5 flex items-center gap-1.5 text-[11px] text-[var(--ink-muted)]">
                            <span
                              className="h-1.5 w-1.5 rounded-full"
                              style={{ backgroundColor: String(col) }}
                            />
                            <span>{name}</span>
                          </div>
                          <div className="font-mono-num text-[12.5px] font-medium text-[var(--ink-primary)]">
                            {val} ms
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="mb-2 flex items-center justify-between text-[12.5px] font-semibold text-[var(--ink-primary)]">
                      <span className="inline-flex items-center gap-1.5">
                        <TrendingUp size={13.5} className="text-[var(--cobalt)]" />
                        <span>{t("drawer.latencyTrend")}</span>
                      </span>
                      <span className="font-mono-num text-[11px] font-normal text-[var(--ink-muted)]">
                        {metaW}
                      </span>
                    </div>
                    <HiDPIChart
                      seriesA={svc.p95Hist}
                      seriesB={svc.p50Hist}
                      colorAVar={svc.status === "warn" ? "--amber" : "--cobalt"}
                      colorBVar="--jade"
                      fillLight={
                        svc.status === "warn" ? "rgba(225,150,53,0.15)" : "rgba(37,88,217,0.11)"
                      }
                      fillDark={
                        svc.status === "warn" ? "rgba(225,150,53,0.18)" : "rgba(82,133,246,0.20)"
                      }
                      theme={theme}
                      startLabel={startLabel}
                      midLabel={midLabel}
                      nowLabel={t("chartNow")}
                      onHoverChange={setChartAHover}
                    />
                  </div>
                  <div>
                    <div className="mb-2 flex items-center justify-between text-[12.5px] font-semibold text-[var(--ink-primary)]">
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin size={13.5} className="text-[var(--jade)]" />
                        <span>{t("drawer.probesSection")}</span>
                      </span>
                      <span className="font-mono-num text-[11px] font-normal text-[var(--ink-muted)]">
                        {t("drawer.probesCount", { count: svc.probes.length })}
                      </span>
                    </div>
                    <div className="overflow-hidden rounded-[16px] border border-[var(--border-subtle)]">
                      {svc.probes.map((p) => (
                        <div
                          key={p.region}
                          className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-[12.5px] last:border-b-0"
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className="h-1.5 w-1.5 rounded-full"
                              style={{
                                backgroundColor: p.ms > 200 ? "var(--amber)" : "var(--jade)",
                              }}
                            />
                            <MapPin size={12} className="shrink-0 text-[var(--ink-muted)]" />
                            <span className="text-[var(--ink-primary)]">{p.region}</span>
                          </div>
                          <div className="font-mono-num flex items-center gap-3 text-[12px]">
                            <span className="rounded-full bg-[var(--bg-recessed)] px-2 py-0.5 text-[10.5px] text-[var(--ink-secondary)]">
                              {p.code}
                            </span>
                            <span
                              className="w-14 text-right"
                              style={{
                                color: p.ms > 200 ? "var(--amber)" : "var(--ink-primary)",
                              }}
                            >
                              {p.ms} ms
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="mb-2 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--ink-primary)]">
                      <ShieldCheck size={13.5} className="text-[var(--jade)]" />
                      <span>{t("drawer.tlsSection")}</span>
                    </div>
                    <div className="grid grid-cols-1 gap-px overflow-hidden rounded-[16px] border border-[var(--border-subtle)] bg-[var(--border-subtle)] sm:grid-cols-2">
                      {[
                        [t("drawer.tlsIssuer"), svc.tlsIssuer],
                        [t("drawer.tlsCipher"), svc.tlsCipher],
                        [t("drawer.tlsExpire"), svc.tlsExpire || t("drawer.tlsAutoDetect")],
                        [
                          t("drawer.tlsPolicy"),
                          t(svc.tlsDays <= 21 ? "drawer.tlsPolicyPending" : "drawer.tlsPolicyAuto"),
                        ],
                      ].map(([k, v]) => (
                        <div
                          key={k}
                          className="flex flex-col gap-0.5 bg-[var(--bg-surface)] px-3.5 py-2.5"
                        >
                          <span className="text-[11px] text-[var(--ink-muted)]">{k}</span>
                          <span className="font-mono-num text-[12.5px] text-[var(--ink-primary)]">
                            {v}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                  {isAdmin && (
                    <div className="border-t border-[var(--border-subtle)] pt-3">
                      <button
                        type="button"
                        onClick={() => {
                          if (confirmDeleteKey === targetKey) {
                            setConfirmDeleteKey("");
                            onDeleteService(svc.id, svc.name);
                          } else {
                            setConfirmDeleteKey(targetKey);
                          }
                        }}
                        className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-full border border-[var(--carmine)]/30 bg-[var(--carmine)]/8 text-[12.5px] font-medium text-[var(--carmine)] transition-colors hover:bg-[var(--carmine)]/15"
                      >
                        <Trash2 size={14} />
                        <span>
                          {t(
                            confirmDeleteKey === targetKey
                              ? "drawer.confirmDelete"
                              : "drawer.deleteService",
                          )}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              </>
            );
          })()}
      </aside>
    </>
  );
}
