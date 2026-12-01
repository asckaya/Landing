import {
  Activity,
  Gauge,
  Globe,
  Languages,
  LayoutGrid,
  Lock,
  Moon,
  Server,
  Sun,
  Unlock,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import type { NavView, TimeRange } from "../../shared/types";
import { BrandLogo } from "./BrandLogo";

interface TopNavProps {
  view: NavView;
  onViewChange: (v: NavView) => void;
  range: TimeRange;
  onRangeChange: (r: TimeRange) => void;
  live: boolean;
  onToggleLive: () => void;
  theme: "light" | "dark";
  onToggleTheme: () => void;
  dataSource: "d1" | "demo";
  isAdmin: boolean;
  onOpenAdmin: () => void;
}

const NAV_ITEMS: Array<{
  id: NavView;
  icon: typeof LayoutGrid;
}> = [
  { id: "overview", icon: LayoutGrid },
  { id: "vps", icon: Server },
  { id: "quota", icon: Gauge },
  { id: "web", icon: Globe },
  { id: "signals", icon: Activity },
];

const RANGES: TimeRange[] = ["1H", "24H", "7D", "30D"];

export function TopNav({
  view,
  onViewChange,
  range,
  onRangeChange,
  live,
  onToggleLive,
  theme,
  onToggleTheme,
  dataSource,
  isAdmin,
  onOpenAdmin,
}: TopNavProps) {
  const { t, i18n } = useTranslation();
  const isZh = (i18n.resolvedLanguage ?? i18n.language).startsWith("zh");

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-[var(--border-hairline)] bg-[var(--bg-nav)] backdrop-blur-xl">
        <div className="mx-auto flex h-[58px] max-w-[1240px] items-center justify-between gap-3 px-4 sm:h-[60px] sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => onViewChange("overview")}
              className="inline-flex items-center gap-2.5 text-[var(--ink-primary)] focus-visible:outline-2 focus-visible:outline-[var(--cobalt)]"
            >
              <BrandLogo size={26} />
              <span className="text-[15.5px] font-semibold tracking-[-0.025em]">Landing</span>
            </button>

            <span className="hidden h-3.5 w-px bg-[var(--border-strong)] opacity-70 sm:inline-block" />

            <button
              type="button"
              onClick={onToggleLive}
              title={t("nav.liveTitle")}
              className="inline-flex h-[26px] items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-[11.5px] text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
            >
              <span
                className={`relative h-[7px] w-[7px] shrink-0 rounded-full ${
                  live ? "pulse-ring bg-[var(--jade)]" : "bg-[var(--ink-muted)]"
                }`}
              />
              <span className="font-mono-num whitespace-nowrap">
                {live ? t(dataSource === "d1" ? "nav.liveD1" : "nav.liveDemo") : t("nav.paused")}
              </span>
            </button>
          </div>
          <nav
            aria-label={t("nav.mainAria")}
            className="hidden items-center gap-0.5 rounded-[10px] bg-[var(--bg-recessed)] p-[3px] md:inline-flex"
          >
            {NAV_ITEMS.map((item) => {
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onViewChange(item.id)}
                  className={`h-7 whitespace-nowrap rounded-[7px] px-3 text-[13px] font-medium transition-all ${
                    active
                      ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-[0_1px_2px_rgba(14,19,24,0.08)]"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  {t(`nav.items.${item.id}.label`)}
                </button>
              );
            })}
          </nav>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <div
              role="group"
              aria-label={t("nav.rangeAria")}
              className="hidden items-center rounded-[8px] bg-[var(--bg-recessed)] p-[2px] lg:inline-flex"
            >
              {RANGES.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => onRangeChange(r)}
                  className={`font-mono-num h-[26px] rounded-[6px] px-2.5 text-[11px] font-medium transition-all ${
                    range === r
                      ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-[0_1px_2px_rgba(14,19,24,0.08)]"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onOpenAdmin}
              aria-label={t("nav.adminAria")}
              className={`inline-flex h-[30px] items-center gap-1.5 rounded-[8px] border px-2.5 text-[12px] font-medium transition-colors ${
                isAdmin
                  ? "border-[var(--jade)]/35 bg-[var(--jade-soft)] text-[var(--jade)]"
                  : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
              }`}
            >
              {isAdmin ? (
                <Unlock size={13.5} strokeWidth={1.9} />
              ) : (
                <Lock size={13.5} strokeWidth={1.8} />
              )}
              {isAdmin && <span className="hidden sm:inline">{t("nav.adminUnlocked")}</span>}
            </button>

            <button
              type="button"
              onClick={() => void i18n.changeLanguage(isZh ? "en" : "zh")}
              aria-label={t("nav.langAria")}
              className="inline-flex h-[30px] items-center gap-1.5 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-[12px] font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
            >
              <Languages size={14} strokeWidth={1.8} />
              <span className="font-mono-num">{t("nav.langSwitchLabel")}</span>
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={t("nav.themeAria")}
              className="inline-flex h-[30px] items-center gap-1.5 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-[12px] font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
            >
              {theme === "light" ? (
                <Moon size={14} strokeWidth={1.8} />
              ) : (
                <Sun size={14} strokeWidth={1.8} />
              )}
              <span className="hidden sm:inline">
                {t(theme === "light" ? "nav.themeDark" : "nav.themeLight")}
              </span>
            </button>
          </div>
        </div>
      </header>
      <nav
        aria-label={t("nav.mobileAria")}
        className="safe-pb fixed right-0 bottom-0 left-0 z-40 border-t border-[var(--border-hairline)] bg-[var(--bg-nav)] backdrop-blur-xl md:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-5 px-2 pt-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onViewChange(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-lg py-1 transition-colors ${
                  active ? "text-[var(--ink-primary)]" : "text-[var(--ink-muted)]"
                }`}
              >
                <span
                  className={`flex h-6 w-10 items-center justify-center rounded-full transition-colors ${
                    active ? "bg-[var(--cobalt-soft)] text-[var(--cobalt)]" : ""
                  }`}
                >
                  <Icon size={16} strokeWidth={active ? 2.1 : 1.75} />
                </span>
                <span className="text-[10.5px] font-medium leading-tight">
                  {t(`nav.items.${item.id}.short`)}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
