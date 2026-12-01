import NumberFlow from "@number-flow/react";
import {
  Activity,
  AlertTriangle,
  Globe,
  Layers,
  Lock,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Webhook,
  Zap,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { CreateServiceRequest, TimeRange, WebService } from "../../shared/types";
import { RANGE_META } from "../utils/quota";
import { FilterPillGroup } from "./FilterPillGroup";
import { SPRING_GENTLE, SPRING_SNAPPY } from "./MotionPrimitives";
import { SectionIcon, ServiceFavicon } from "./NodeEmblems";

const CADENCE_SLOTS = 36;

interface WebSectionProps {
  services: WebService[];
  range: TimeRange;
  probing: boolean;
  isAdmin: boolean;
  addingService: boolean;
  onProbeNow: () => void;
  onAddService: (body: CreateServiceRequest) => Promise<void>;
  onSelectService: (id: string) => void;
}

interface TooltipState {
  x: number;
  y: number;
  title: string;
  sub: string;
}

export function WebSection({
  services,
  range,
  probing,
  isAdmin,
  addingService,
  onProbeNow,
  onAddService,
  onSelectService,
}: WebSectionProps) {
  const { t } = useTranslation();
  const [filter, setFilter] = useState<"all" | "warn" | "api" | "site">("all");
  const [query, setQuery] = useState("");
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [svcName, setSvcName] = useState("");
  const [svcUrl, setSvcUrl] = useState("");
  const [svcCategory, setSvcCategory] = useState<"api" | "site">("site");
  const [svcExpected, setSvcExpected] = useState("200");

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = svcName.trim();
    const url = svcUrl.trim();
    if (!name || !url) return;
    const expectedStatus = Math.max(100, Math.min(599, Number(svcExpected) || 200));
    await onAddService({ name, url, category: svcCategory, expectedStatus });
    setSvcName("");
    setSvcUrl("");
    setSvcExpected("200");
    setShowAddForm(false);
  };

  const webFilterOptions = [
    { value: "all", label: t("web.filters.all"), icon: Layers },
    { value: "warn", label: t("web.filters.warn"), icon: AlertTriangle },
    { value: "api", label: t("web.filters.api"), icon: Webhook },
    { value: "site", label: t("web.filters.site"), icon: Globe },
  ] as const;

  const q = query.trim().toLowerCase();
  const filtered = services.filter((s) => {
    if (filter === "warn" && s.status === "ok") return false;
    if (filter === "api" && s.category !== "api") return false;
    if (filter === "site" && s.category !== "site") return false;
    if (q && !s.name.toLowerCase().includes(q) && !s.shortUrl.toLowerCase().includes(q)) {
      return false;
    }
    return true;
  });

  const showSlotTooltip = (svc: WebService, idx: number, el: HTMLElement) => {
    const slot = svc.cadence[idx];
    if (!slot) return;
    const minsAgo = Math.round((svc.cadence.length - 1 - idx) * RANGE_META[range].cadenceStepMin);
    const timeLabel =
      minsAgo === 0
        ? t("web.timeCurrent")
        : minsAgo < 60
          ? t("web.timeMinsAgo", { m: minsAgo })
          : minsAgo < 1440
            ? t("web.timeHoursAgo", { h: (minsAgo / 60).toFixed(1) })
            : t("web.timeDaysAgo", { d: (minsAgo / 1440).toFixed(1) });
    const statusText =
      slot.state === "down"
        ? t("web.statusDown")
        : slot.state === "warn"
          ? t("web.statusWarn")
          : t("web.statusOk");
    const rect = el.getBoundingClientRect();
    setTooltip({
      x: Math.max(132, Math.min(window.innerWidth - 132, rect.left + rect.width / 2)),
      y: rect.top,
      title: `${svc.name} · ${timeLabel}`,
      sub: t("web.tooltipSub", {
        status: statusText,
        avail: slot.avail.toFixed(1),
        lat: slot.latency,
      }),
    });
  };

  const rangeLabel = t(`rangeLabels.${range}`);

  return (
    <section aria-label={t("web.aria")} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <SectionIcon icon={Globe} tone="jade" />
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <h2 className="m-0 text-[16px] font-semibold tracking-[-0.015em] text-[var(--ink-primary)]">
              {t("web.title")}
            </h2>
            <span className="font-mono-num text-[12px] text-[var(--ink-muted)]">
              {t("web.subtitle", { count: filtered.length, range: rangeLabel })}
            </span>
          </div>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <FilterPillGroup
            label={t("web.filterAria")}
            value={filter}
            options={webFilterOptions}
            onChange={setFilter}
          />

          <div className="relative flex min-w-[140px] flex-1 items-center sm:min-w-0 sm:flex-initial">
            <Search
              size={13}
              className="pointer-events-none absolute left-3 text-[var(--ink-muted)]"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("web.searchPlaceholder")}
              aria-label={t("web.searchAria")}
              className="h-[30px] w-full rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] pr-3 pl-[32px] text-[12.5px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--cobalt)] focus:outline-none sm:w-[190px] sm:focus:w-[216px]"
            />
          </div>

          <button
            type="button"
            onClick={onProbeNow}
            disabled={probing}
            className="inline-flex h-[30px] shrink-0 items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-[12px] font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] disabled:opacity-60"
          >
            <RefreshCw size={13} className={probing ? "animate-spin" : ""} />
            <span>{t("web.probeNow")}</span>
          </button>

          {isAdmin && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => setShowAddForm((prev) => !prev)}
              className="inline-flex h-[30px] shrink-0 items-center gap-1 rounded-full bg-[var(--cobalt)] px-3 text-[12px] font-medium text-white transition-opacity hover:opacity-90"
            >
              <Plus size={13.5} />
              <span>{t("web.addBtn")}</span>
            </motion.button>
          )}
        </div>
      </div>

      <AnimatePresence initial={false}>
        {isAdmin && showAddForm && (
          <motion.form
            key="add-service-form"
            initial={{ opacity: 0, height: 0, y: -6 }}
            animate={{ opacity: 1, height: "auto", y: 0 }}
            exit={{ opacity: 0, height: 0, y: -6 }}
            transition={SPRING_GENTLE}
            onSubmit={(e) => void handleAddSubmit(e)}
            className="overflow-hidden"
          >
            <div className="surface-card flex flex-col gap-3 rounded-[22px] p-4 sm:p-5">
              <div className="text-[13.5px] font-semibold text-[var(--ink-primary)]">
                {t("web.addTitle")}
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1.6fr_140px_110px]">
                <label className="flex flex-col gap-1 text-[11.5px] text-[var(--ink-muted)]">
                  <span>{t("web.fieldName")}</span>
                  <input
                    type="text"
                    required
                    value={svcName}
                    onChange={(e) => setSvcName(e.target.value)}
                    placeholder={t("web.fieldNamePlaceholder")}
                    className="h-9 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface-hover)] px-3 text-[13px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--cobalt)] focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11.5px] text-[var(--ink-muted)]">
                  <span>{t("web.fieldUrl")}</span>
                  <input
                    type="url"
                    required
                    value={svcUrl}
                    onChange={(e) => setSvcUrl(e.target.value)}
                    placeholder={t("web.fieldUrlPlaceholder")}
                    className="font-mono-num h-9 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface-hover)] px-3 text-[12.5px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--cobalt)] focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11.5px] text-[var(--ink-muted)]">
                  <span>{t("web.fieldCategory")}</span>
                  <select
                    value={svcCategory}
                    onChange={(e) => setSvcCategory(e.target.value === "api" ? "api" : "site")}
                    className="h-9 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface-hover)] px-2.5 text-[12.5px] text-[var(--ink-primary)] focus:border-[var(--cobalt)] focus:outline-none"
                  >
                    <option value="site">{t("web.fieldCategorySite")}</option>
                    <option value="api">{t("web.fieldCategoryApi")}</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-[11.5px] text-[var(--ink-muted)]">
                  <span>{t("web.fieldExpected")}</span>
                  <input
                    type="number"
                    min={100}
                    max={599}
                    value={svcExpected}
                    onChange={(e) => setSvcExpected(e.target.value)}
                    className="font-mono-num h-9 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface-hover)] px-3 text-[12.5px] text-[var(--ink-primary)] focus:border-[var(--cobalt)] focus:outline-none"
                  />
                </label>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="h-8 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 text-[12px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                >
                  {t("web.cancelBtn")}
                </button>
                <button
                  type="submit"
                  disabled={addingService}
                  className="h-8 rounded-full bg-[var(--cobalt)] px-4 text-[12px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60"
                >
                  {t("web.saveBtn")}
                </button>
              </div>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      <div className="surface-card overflow-hidden rounded-[22px]">
        <div className="hidden grid-cols-[minmax(220px,1.4fr)_minmax(240px,1.8fr)_76px_84px_106px] gap-4 border-b border-[var(--border-hairline)] bg-[var(--bg-surface-hover)] px-5 py-2.5 text-[11.5px] font-medium text-[var(--ink-muted)] lg:grid">
          <span className="inline-flex items-center gap-1.5">
            <Globe size={12} />
            <span>{t("web.colService")}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Activity size={12} />
            <span>{t("web.colCadence", { range: rangeLabel })}</span>
          </span>
          <span className="inline-flex items-center justify-end gap-1.5">
            <ShieldCheck size={12} />
            <span>{t("web.colUptime")}</span>
          </span>
          <span className="inline-flex items-center justify-end gap-1.5">
            <Zap size={12} />
            <span>{t("web.colLatency")}</span>
          </span>
          <span className="inline-flex items-center justify-end gap-1.5">
            <Lock size={12} />
            <span>{t("web.colTls")}</span>
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="py-10 text-center text-[13px] text-[var(--ink-muted)]">
            {t("web.empty")}
          </div>
        ) : (
          filtered.map((s) => {
            const tlsWarn = s.tlsDays <= 21;
            const tlsText = s.proto === "TCP" ? t("web.mtlsValid") : `TLS ${s.tlsDays}d`;
            const recentCadence = s.cadence.slice(-CADENCE_SLOTS);
            const padCount = Math.max(0, CADENCE_SLOTS - recentCadence.length);

            return (
              <div
                key={s.id}
                role="button"
                tabIndex={0}
                onClick={() => onSelectService(s.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectService(s.id);
                  }
                }}
                className="flex cursor-pointer flex-col gap-2.5 border-b border-[var(--border-subtle)] px-4 py-3.5 transition-colors last:border-b-0 hover:bg-[var(--bg-surface-hover)] sm:px-5 lg:grid lg:grid-cols-[minmax(220px,1.4fr)_minmax(240px,1.8fr)_76px_84px_106px] lg:items-center lg:gap-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-3">
                    <ServiceFavicon
                      url={s.url}
                      proto={s.proto}
                      category={s.category}
                      status={s.status}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-[14px] font-medium text-[var(--ink-primary)]">
                          {s.name}
                        </span>
                        <span className="font-mono-num shrink-0 rounded-full bg-[var(--bg-recessed)] px-2 py-0.5 text-[10px] font-medium text-[var(--ink-secondary)]">
                          {s.proto}
                        </span>
                      </div>
                      <div className="font-mono-num mt-0.5 truncate text-[11.5px] text-[var(--ink-muted)]">
                        {s.shortUrl}
                      </div>
                    </div>
                  </div>
                  <div
                    className={`font-mono-num shrink-0 text-[13px] transition-opacity lg:hidden ${
                      probing ? "opacity-35" : ""
                    }`}
                    style={{
                      color:
                        s.status === "down"
                          ? "var(--carmine)"
                          : s.status === "warn"
                            ? "var(--amber)"
                            : "var(--ink-primary)",
                      fontWeight: s.status !== "ok" ? 600 : 500,
                    }}
                  >
                    {s.latency} ms
                  </div>
                </div>
                <div
                  className="flex h-[26px] items-end gap-[3px] py-0.5"
                  onMouseLeave={() => setTooltip(null)}
                >
                  {Array.from({ length: padCount }).map((_, padIdx) => (
                    <span
                      key={`pad-${padIdx}`}
                      aria-hidden="true"
                      className="h-[38%] flex-1 rounded-full bg-[var(--bg-recessed)] opacity-65"
                    />
                  ))}
                  {recentCadence.map((slot, idx) => {
                    const origIdx = s.cadence.length - recentCadence.length + idx;
                    return (
                      <span
                        key={origIdx}
                        onMouseEnter={(e) => showSlotTooltip(s, origIdx, e.currentTarget)}
                        className="flex-1 origin-bottom rounded-full transition-transform duration-150 hover:scale-y-[1.18] hover:opacity-100"
                        style={{
                          height: `${slot.heightPct}%`,
                          backgroundColor:
                            slot.state === "down"
                              ? "var(--carmine)"
                              : slot.state === "warn"
                                ? "var(--amber)"
                                : "var(--jade)",
                          opacity: slot.state === "ok" ? 0.85 : 0.96,
                        }}
                      />
                    );
                  })}
                </div>
                <div className="flex items-center justify-between text-[11.5px] lg:hidden">
                  <span className="font-mono-num text-[var(--ink-secondary)]">
                    {t("web.uptimeLabel")}{" "}
                    <strong className="text-[var(--ink-primary)]">{s.uptime.toFixed(2)}%</strong>
                  </span>
                  <span
                    className={`font-mono-num inline-flex h-[22px] items-center gap-1 rounded-full px-2.5 text-[11px] ${
                      tlsWarn
                        ? "border border-[var(--amber-border)] bg-[var(--amber-soft)] text-[var(--amber)]"
                        : "bg-[var(--bg-recessed)] text-[var(--ink-secondary)]"
                    }`}
                  >
                    {tlsWarn ? <ShieldAlert size={10.5} /> : <Lock size={10} />}
                    <span>{tlsText}</span>
                  </span>
                </div>
                <div className="font-mono-num hidden text-right text-[13px] font-medium text-[var(--ink-primary)] lg:block">
                  <NumberFlow
                    value={s.uptime}
                    format={{ minimumFractionDigits: 2, maximumFractionDigits: 2 }}
                    suffix="%"
                  />
                </div>
                <div
                  className={`font-mono-num hidden text-right text-[13px] transition-opacity lg:block ${
                    probing ? "opacity-35" : ""
                  }`}
                  style={{
                    color:
                      s.status === "down"
                        ? "var(--carmine)"
                        : s.status === "warn"
                          ? "var(--amber)"
                          : "var(--ink-primary)",
                    fontWeight: s.status !== "ok" ? 600 : 400,
                  }}
                >
                  <NumberFlow value={s.latency} suffix=" ms" />
                </div>
                <div className="hidden justify-end lg:flex">
                  <span
                    className={`font-mono-num inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-[11px] ${
                      tlsWarn
                        ? "border border-[var(--amber-border)] bg-[var(--amber-soft)] text-[var(--amber)]"
                        : "bg-[var(--bg-recessed)] text-[var(--ink-secondary)]"
                    }`}
                  >
                    {tlsWarn ? <ShieldAlert size={10.5} /> : <Lock size={10} />}
                    <span>{tlsText}</span>
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>
      <AnimatePresence>
        {tooltip && (
          <motion.div
            key="cadence-tooltip"
            role="tooltip"
            initial={{ opacity: 0, scale: 0.94, y: 4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 4 }}
            transition={SPRING_SNAPPY}
            className="pointer-events-none fixed z-50 -mt-2 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-[14px] border border-white/12 bg-[var(--bg-tooltip)] px-3 py-2 text-[11.5px] leading-[1.45] text-[var(--text-tooltip)] shadow-xl backdrop-blur-md"
            style={{ left: tooltip.x, top: tooltip.y }}
          >
            <div className="mb-0.5 font-semibold">{tooltip.title}</div>
            <div className="font-mono-num opacity-85">{tooltip.sub}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
