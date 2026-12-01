import NumberFlow from "@number-flow/react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  Clock,
  Compass,
  Copy,
  Cpu,
  Eye,
  EyeOff,
  Gauge,
  Globe,
  HardDrive,
  LayoutGrid,
  List,
  MapPin,
  MemoryStick,
  Plus,
  Server,
  Terminal,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { BillingMode, VpsNode } from "../../shared/types";
import { cn } from "../utils/cn";
import {
  computeNodeQuota,
  computeSparkPoints,
  formatQuotaLimit,
  formatTraffic,
  meterColor,
} from "../utils/quota";
import { FilterPillGroup } from "./FilterPillGroup";
import { AnimatedTraffic, SPRING_GENTLE, SPRING_SNAPPY, SpotlightCard } from "./MotionPrimitives";
import { OsBadge, RegionBadge, SectionIcon } from "./NodeEmblems";
import { ModePill, QuotaBar } from "./QuotaBar";

const INSTALL_SCRIPT_URL =
  "https://raw.githubusercontent.com/asckaya/Landing/main/scripts/install-agent.sh";

function shellQuote(val: string): string {
  return `'${val.replace(/'/g, `'\\''`)}'`;
}

interface VpsSectionProps {
  nodes: VpsNode[];
  isAdmin: boolean;
  onSelectNode: (id: string) => void;
  onCopy: (text: string, label: string) => void;
}

export function VpsSection({ nodes, isAdmin, onSelectNode, onCopy }: VpsSectionProps) {
  const { t } = useTranslation();
  const [region, setRegion] = useState<"all" | "apac" | "euus">("all");
  const [layout, setLayout] = useState<"grid" | "list">("grid");
  const [showConnect, setShowConnect] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showToken, setShowToken] = useState(false);

  const [nodeId, setNodeId] = useState("");
  const [nodeName, setNodeName] = useState("");
  const [iata, setIata] = useState("NRT");
  const [location, setLocation] = useState("Japan · Tokyo");
  const [regionGroup, setRegionGroup] = useState<"apac" | "euus">("apac");
  const [billingMode, setBillingMode] = useState<BillingMode>("both");
  const [quotaGb, setQuotaGb] = useState("2048");
  const [resetDay, setResetDay] = useState("1");
  const [alertThreshold, setAlertThreshold] = useState("85");
  const [agentToken, setAgentToken] = useState("");

  const installCommand = useMemo(() => {
    const endpoint =
      typeof window !== "undefined" ? window.location.origin : "https://your-worker.workers.dev";
    const flags: string[] = [
      `--endpoint ${shellQuote(endpoint)}`,
      `--token ${shellQuote(agentToken.trim() || "<YOUR_AGENT_TOKEN>")}`,
    ];
    if (nodeId.trim()) flags.push(`--id ${shellQuote(nodeId.trim())}`);
    if (nodeName.trim()) flags.push(`--name ${shellQuote(nodeName.trim())}`);
    if (iata.trim()) flags.push(`--iata ${shellQuote(iata.trim().toUpperCase().slice(0, 3))}`);
    if (location.trim()) flags.push(`--location ${shellQuote(location.trim())}`);
    flags.push(`--region-group ${shellQuote(regionGroup)}`);
    flags.push(`--billing-mode ${shellQuote(billingMode)}`);
    const quotaNum = Math.max(1, Math.round(Number(quotaGb) || 2048));
    const resetNum = Math.max(1, Math.min(28, Math.round(Number(resetDay) || 1)));
    const alertNum = Math.max(50, Math.min(99, Math.round(Number(alertThreshold) || 85)));
    flags.push(`--quota-gb ${quotaNum}`);
    flags.push(`--reset-day ${resetNum}`);
    flags.push(`--alert-threshold ${alertNum}`);
    return `curl -fsSL ${INSTALL_SCRIPT_URL} | sudo bash -s -- \\\n  ${flags.join(" \\\n  ")}`;
  }, [
    agentToken,
    nodeId,
    nodeName,
    iata,
    location,
    regionGroup,
    billingMode,
    quotaGb,
    resetDay,
    alertThreshold,
  ]);

  const handleCopyCommand = () => {
    onCopy(installCommand, t("vps.copyCmdToastLabel"));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const regionOptions = [
    { value: "all", label: t("vps.regions.all"), icon: Globe },
    { value: "apac", label: t("vps.regions.apac"), icon: Compass },
    { value: "euus", label: t("vps.regions.euus"), icon: MapPin },
  ] as const;

  const filtered = nodes.filter((n) => region === "all" || n.regionGroup === region);

  return (
    <section aria-label={t("vps.aria")} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <SectionIcon icon={Server} tone="cobalt" />
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <h2 className="m-0 text-[16px] font-semibold tracking-[-0.015em] text-[var(--ink-primary)]">
              {t("vps.title")}
            </h2>
            <span className="font-mono-num text-[12px] text-[var(--ink-muted)]">
              {t("vps.onlineCount", { count: filtered.length })}
            </span>
          </div>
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
            className="inline-flex items-center rounded-full bg-[var(--bg-recessed)] p-[2.5px]"
          >
            {(
              [
                ["grid", t("vps.layoutGrid"), LayoutGrid],
                ["list", t("vps.layoutList"), List],
              ] as const
            ).map(([key, label, Icon]) => {
              const active = layout === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setLayout(key)}
                  className={cn(
                    "font-mono-num relative inline-flex h-[26px] items-center gap-1.5 rounded-full px-2.5 text-[11px] font-medium transition-colors sm:px-3",
                    active
                      ? "text-[var(--ink-primary)]"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]",
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="vps-layout-pill"
                      transition={SPRING_SNAPPY}
                      className="liquid-glass-lens absolute inset-0 rounded-full"
                    />
                  )}
                  <Icon
                    size={12}
                    strokeWidth={1.9}
                    className={cn(
                      "relative z-10 shrink-0",
                      active ? "text-[var(--cobalt)]" : "opacity-75",
                    )}
                  />
                  <span className="relative z-10">{label}</span>
                </button>
              );
            })}
          </div>

          {isAdmin && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => setShowConnect((prev) => !prev)}
              className="inline-flex h-[30px] shrink-0 items-center gap-1 rounded-full bg-[var(--cobalt)] px-3 text-[12px] font-medium text-white transition-opacity hover:opacity-90"
            >
              <Plus size={13.5} />
              <span>{t("vps.connectBtn")}</span>
            </motion.button>
          )}
        </div>
      </div>

      <AnimatePresence initial={false}>
        {isAdmin && showConnect && (
          <motion.div
            key="connect-vps-panel"
            initial={{ opacity: 0, height: 0, y: -6 }}
            animate={{ opacity: 1, height: "auto", y: 0 }}
            exit={{ opacity: 0, height: 0, y: -6 }}
            transition={SPRING_GENTLE}
            className="overflow-hidden"
          >
            <div className="surface-card flex flex-col gap-3.5 rounded-[22px] p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 text-[13.5px] font-semibold text-[var(--ink-primary)]">
                    <Terminal size={14} className="text-[var(--cobalt)]" />
                    <span>{t("vps.connectTitle")}</span>
                  </div>
                  <p className="mt-1 text-[12px] text-[var(--ink-secondary)]">
                    {t("vps.connectDesc")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowConnect(false)}
                  className="h-7 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-[11.5px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                >
                  {t("web.cancelBtn")}
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="flex flex-col gap-1 text-[11.5px] text-[var(--ink-muted)]">
                  <span>{t("vps.fieldId")}</span>
                  <input
                    type="text"
                    value={nodeId}
                    onChange={(e) => setNodeId(e.target.value)}
                    placeholder={t("vps.fieldIdPlaceholder")}
                    className="font-mono-num h-9 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface-hover)] px-3 text-[12.5px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--cobalt)] focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11.5px] text-[var(--ink-muted)]">
                  <span>{t("vps.fieldName")}</span>
                  <input
                    type="text"
                    value={nodeName}
                    onChange={(e) => setNodeName(e.target.value)}
                    placeholder={t("vps.fieldNamePlaceholder")}
                    className="h-9 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface-hover)] px-3 text-[12.5px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--cobalt)] focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11.5px] text-[var(--ink-muted)]">
                  <span>{t("vps.fieldIata")}</span>
                  <input
                    type="text"
                    maxLength={3}
                    value={iata}
                    onChange={(e) => setIata(e.target.value.toUpperCase())}
                    placeholder="NRT"
                    className="font-mono-num h-9 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface-hover)] px-3 text-[12.5px] uppercase text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--cobalt)] focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11.5px] text-[var(--ink-muted)]">
                  <span>{t("vps.fieldLocation")}</span>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder={t("vps.fieldLocationPlaceholder")}
                    className="h-9 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface-hover)] px-3 text-[12.5px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--cobalt)] focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-1 text-[11.5px] text-[var(--ink-muted)]">
                  <span>{t("vps.fieldRegion")}</span>
                  <select
                    value={regionGroup}
                    onChange={(e) => setRegionGroup(e.target.value === "euus" ? "euus" : "apac")}
                    className="h-9 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface-hover)] px-2.5 text-[12.5px] text-[var(--ink-primary)] focus:border-[var(--cobalt)] focus:outline-none"
                  >
                    <option value="apac">{t("vps.regions.apac")}</option>
                    <option value="euus">{t("vps.regions.euus")}</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-[11.5px] text-[var(--ink-muted)]">
                  <span>{t("vps.fieldBillingMode")}</span>
                  <select
                    value={billingMode}
                    onChange={(e) => {
                      const v = e.target.value;
                      setBillingMode(v === "out" || v === "in" ? v : "both");
                    }}
                    className="h-9 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface-hover)] px-2.5 text-[12.5px] text-[var(--ink-primary)] focus:border-[var(--cobalt)] focus:outline-none"
                  >
                    <option value="both">{t("billing.both.label")}</option>
                    <option value="out">{t("billing.out.label")}</option>
                    <option value="in">{t("billing.in.label")}</option>
                  </select>
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <label className="flex flex-col gap-1 text-[11.5px] text-[var(--ink-muted)]">
                    <span className="truncate">{t("vps.fieldQuotaGb")}</span>
                    <input
                      type="number"
                      min={1}
                      value={quotaGb}
                      onChange={(e) => setQuotaGb(e.target.value)}
                      className="font-mono-num h-9 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface-hover)] px-2.5 text-[12.5px] text-[var(--ink-primary)] focus:border-[var(--cobalt)] focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-[11.5px] text-[var(--ink-muted)]">
                    <span className="truncate">{t("vps.fieldResetDay")}</span>
                    <input
                      type="number"
                      min={1}
                      max={28}
                      value={resetDay}
                      onChange={(e) => setResetDay(e.target.value)}
                      className="font-mono-num h-9 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface-hover)] px-2.5 text-[12.5px] text-[var(--ink-primary)] focus:border-[var(--cobalt)] focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-[11.5px] text-[var(--ink-muted)]">
                    <span className="truncate">{t("vps.fieldAlertThreshold")}</span>
                    <input
                      type="number"
                      min={50}
                      max={99}
                      value={alertThreshold}
                      onChange={(e) => setAlertThreshold(e.target.value)}
                      className="font-mono-num h-9 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface-hover)] px-2.5 text-[12.5px] text-[var(--ink-primary)] focus:border-[var(--cobalt)] focus:outline-none"
                    />
                  </label>
                </div>
                <label className="flex flex-col gap-1 text-[11.5px] text-[var(--ink-muted)]">
                  <span className="truncate">{t("vps.fieldAgentToken")}</span>
                  <div className="relative flex items-center">
                    <input
                      type={showToken ? "text" : "password"}
                      value={agentToken}
                      onChange={(e) => setAgentToken(e.target.value)}
                      placeholder={t("vps.fieldAgentTokenPlaceholder")}
                      autoComplete="off"
                      className="font-mono-num h-9 w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface-hover)] pr-8 pl-3 text-[12px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--cobalt)] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowToken((prev) => !prev)}
                      className="absolute right-2 text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                      aria-label="Toggle token visibility"
                    >
                      {showToken ? <EyeOff size={13.5} /> : <Eye size={13.5} />}
                    </button>
                  </div>
                </label>
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11.5px] font-medium text-[var(--ink-secondary)]">
                    {t("vps.installCmdLabel")}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyCommand}
                    className="inline-flex h-7 items-center gap-1.5 rounded-full bg-[var(--cobalt)] px-3 text-[11.5px] font-medium text-white transition-opacity hover:opacity-90"
                  >
                    {copied ? <Check size={13} /> : <Copy size={13} />}
                    <span>{copied ? t("vps.copiedCmd") : t("vps.copyCmd")}</span>
                  </button>
                </div>
                <pre className="font-mono-num overflow-x-auto rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-recessed)] p-3 text-[11.5px] leading-[1.6] text-[var(--ink-primary)]">
                  <code>{installCommand}</code>
                </pre>
                <div className="text-[11.5px] text-[var(--ink-muted)]">{t("vps.connectHint")}</div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {filtered.length === 0 ? (
        <div className="surface-card flex flex-col items-center justify-center gap-2.5 rounded-[22px] px-5 py-10 text-center">
          <div className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-recessed)] text-[var(--ink-muted)]">
            <Server size={16} />
          </div>
          <div className="text-[13.5px] font-medium text-[var(--ink-primary)]">
            {nodes.length === 0 ? t("vps.emptyTitle") : t("vps.emptyFiltered")}
          </div>
          {nodes.length === 0 && (
            <>
              <div className="max-w-md text-[12px] text-[var(--ink-muted)]">
                {isAdmin ? t("vps.emptyHintAdmin") : t("vps.emptyHintGuest")}
              </div>
              {isAdmin && !showConnect && (
                <button
                  type="button"
                  onClick={() => setShowConnect(true)}
                  className="mt-1 inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--cobalt)] px-4 text-[12px] font-medium text-white transition-opacity hover:opacity-90"
                >
                  <Plus size={13.5} />
                  <span>{t("vps.emptyConnectCta")}</span>
                </button>
              )}
            </>
          )}
        </div>
      ) : layout === "grid" ? (
        <div
          className={cn(
            "grid grid-cols-1 gap-4",
            filtered.length === 1
              ? "max-w-xl"
              : filtered.length === 2
                ? "md:grid-cols-2"
                : "md:grid-cols-2 xl:grid-cols-3",
          )}
        >
          {filtered.map((n) => {
            const q = computeNodeQuota(n);
            const valColor =
              q.severity === "crit"
                ? "var(--carmine)"
                : q.severity === "warn"
                  ? "var(--amber)"
                  : "var(--ink-primary)";

            return (
              <SpotlightCard
                key={n.id}
                interactive
                onClick={() => onSelectNode(n.id)}
                className="rounded-[22px] p-4 sm:px-5 sm:py-[18px]"
              >
                <div className="flex items-start justify-between gap-2 sm:gap-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <RegionBadge iata={n.iata} location={n.location} size="md" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-[14.5px] font-semibold tracking-[-0.015em] text-[var(--ink-primary)]">
                          {n.name}
                        </span>
                        <OsBadge os={n.os} arch={n.arch} />
                      </div>
                      <div className="tabular-nums mt-0.5 truncate text-[11.5px] text-[var(--ink-muted)]">
                        {n.location ? `${n.location} · ` : ""}
                        {n.summary}
                      </div>
                    </div>
                  </div>
                  <div className="font-mono-num inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-hover)] px-2 py-0.5 text-[11px] text-[var(--ink-secondary)]">
                    <span className="relative flex h-1.5 w-1.5">
                      <span
                        className={cn(
                          "h-1.5 w-1.5 rounded-full",
                          n.online ? "pulse-ring bg-[var(--jade)]" : "bg-[var(--carmine)]",
                        )}
                      />
                    </span>
                    <span>{n.uptime}</span>
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  {[
                    { icon: Cpu, label: t("vps.cpu"), val: n.cpu, base: "var(--cobalt)" },
                    {
                      icon: MemoryStick,
                      label: t("vps.ram"),
                      val: n.ram,
                      base: "var(--violet)",
                    },
                    {
                      icon: HardDrive,
                      label: t("vps.disk"),
                      val: n.disk,
                      base: "var(--ink-secondary)",
                    },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <div
                        key={item.label}
                        className="grid grid-cols-[54px_minmax(0,1fr)_40px] items-center gap-2.5"
                      >
                        <span className="inline-flex items-center gap-1.5 text-[11.5px] text-[var(--ink-secondary)]">
                          <Icon size={11.5} className="shrink-0 text-[var(--ink-muted)]" />
                          <span>{item.label}</span>
                        </span>
                        <div className="h-[5px] overflow-hidden rounded-full bg-[var(--bg-recessed)]">
                          <div
                            className="h-full rounded-full transition-[width,background-color] duration-500 ease-out"
                            style={{
                              width: `${Math.max(item.val > 0 ? 2 : 0, item.val).toFixed(1)}%`,
                              backgroundColor: meterColor(item.val, item.base),
                            }}
                          />
                        </div>
                        <span className="font-mono-num text-right text-[11.5px] text-[var(--ink-primary)]">
                          <NumberFlow value={Math.round(item.val)} suffix="%" />
                        </span>
                      </div>
                    );
                  })}
                </div>
                <div
                  className="flex flex-col gap-1.5 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface-hover)] px-3 py-2.5"
                  title={t("vps.quotaTooltip", {
                    desc: t(`billing.${n.billingMode}.desc`),
                    days: q.daysLeft,
                  })}
                >
                  <div className="flex items-center justify-between gap-2 text-[11.5px]">
                    <span className="inline-flex items-center gap-1.5 text-[var(--ink-secondary)]">
                      <ArrowUpDown size={11.5} className="shrink-0 text-[var(--ink-muted)]" />
                      <span>{t("vps.cycleTraffic")}</span>
                      <ModePill mode={n.billingMode} />
                    </span>
                    <span
                      className="font-mono-num inline-flex items-baseline gap-1 text-[11px]"
                      style={{
                        color: valColor,
                        fontWeight: q.severity !== "ok" ? 600 : 400,
                      }}
                    >
                      <AnimatedTraffic tb={q.counted} />
                      <span>
                        / {formatQuotaLimit(n.quotaLimitTB)} (
                        {q.pct < 1 && q.pct > 0 ? q.pct.toFixed(1) : q.pct.toFixed(0)}%)
                      </span>
                    </span>
                  </div>
                  <QuotaBar node={n} quota={q} size="sm" />
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5">
                  <svg
                    className="h-5 w-[76px] shrink-0"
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
                      <span className="inline-flex items-center gap-0.5 text-[var(--jade)]">
                        <ArrowDown size={11} strokeWidth={2.2} className="shrink-0" />
                        <NumberFlow
                          value={n.rx}
                          format={{ minimumFractionDigits: 1, maximumFractionDigits: 1 }}
                        />
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-[var(--violet)]">
                        <ArrowUp size={11} strokeWidth={2.2} className="shrink-0" />
                        <NumberFlow
                          value={n.tx}
                          format={{ minimumFractionDigits: 1, maximumFractionDigits: 1 }}
                        />
                        <span className="ml-0.5">MB/s</span>
                      </span>
                    </span>
                    <span title={t("vps.loadTitle")} className="inline-flex items-center gap-1">
                      <Gauge size={11} className="shrink-0 opacity-70" />
                      <span>{n.load[0].toFixed(2)}</span>
                    </span>
                  </div>
                </div>
              </SpotlightCard>
            );
          })}
        </div>
      ) : (
        <div className="surface-card overflow-x-auto rounded-[22px]">
          <table className="w-full min-w-[820px] border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface-hover)] text-left text-[11.5px] font-medium text-[var(--ink-muted)]">
                <th className="px-4 py-3 font-medium">
                  <span className="inline-flex items-center gap-1.5">
                    <Server size={12} />
                    <span>{t("vps.colNode")}</span>
                  </span>
                </th>
                <th className="px-4 py-3 font-medium">
                  <span className="inline-flex items-center gap-1.5">
                    <Cpu size={12} />
                    <span>{t("vps.colCpu")}</span>
                  </span>
                </th>
                <th className="px-4 py-3 font-medium">
                  <span className="inline-flex items-center gap-1.5">
                    <MemoryStick size={12} />
                    <span>{t("vps.colRam")}</span>
                  </span>
                </th>
                <th className="px-4 py-3 font-medium">
                  <span className="inline-flex items-center gap-1.5">
                    <ArrowUpDown size={12} />
                    <span>{t("vps.colBandwidth")}</span>
                  </span>
                </th>
                <th className="px-4 py-3 font-medium">
                  <span className="inline-flex items-center gap-1.5">
                    <Gauge size={12} />
                    <span>{t("vps.colQuota")}</span>
                  </span>
                </th>
                <th className="px-4 py-3 font-medium">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock size={12} />
                    <span>{t("vps.colUptime")}</span>
                  </span>
                </th>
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
                        <span
                          className="h-1.5 w-1.5 shrink-0 rounded-full"
                          style={{
                            backgroundColor: n.online ? "var(--jade)" : "var(--carmine)",
                          }}
                        />
                        <RegionBadge iata={n.iata} location={n.location} size="sm" />
                        <div>
                          <div className="flex items-center gap-1.5 font-medium text-[var(--ink-primary)]">
                            <span>{n.name}</span>
                            <OsBadge os={n.os} arch={n.arch} />
                          </div>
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
                              backgroundColor: meterColor(n.ram, "var(--violet)"),
                            }}
                          />
                        </div>
                        <span className="font-mono-num w-8 text-right text-[12px]">
                          {n.ram.toFixed(0)}%
                        </span>
                      </div>
                    </td>
                    <td className="font-mono-num px-4 py-3 text-[12px]">
                      <span className="text-[var(--jade)]">↓ {n.rx.toFixed(1)}</span>{" "}
                      <span className="text-[var(--violet)]">/ ↑ {n.tx.toFixed(1)} MB/s</span>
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
                          {formatTraffic(q.counted)} / {formatQuotaLimit(n.quotaLimitTB)}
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
