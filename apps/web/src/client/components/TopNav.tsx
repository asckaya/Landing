import { LiquidGlass } from "@sohumsuthar/liquid-glass";
import {
  Activity,
  Bell,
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
import { AnimatePresence, motion } from "motion/react";
import { useTranslation } from "react-i18next";
import type { NavView, TimeRange } from "../../shared/types";
import { BrandLogo } from "./BrandLogo";
import { SPRING_SNAPPY } from "./MotionPrimitives";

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
  notificationCount: number;
  onOpenAdmin: () => void;
  onOpenNotifications: () => void;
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
  notificationCount,
  onOpenAdmin,
  onOpenNotifications,
}: TopNavProps) {
  const { t, i18n } = useTranslation();
  const isZh = (i18n.resolvedLanguage ?? i18n.language).startsWith("zh");

  return (
    <>
      <header className="sticky top-2.5 z-40 mx-auto max-w-[1240px] px-3 sm:top-3.5 sm:px-5 lg:px-6">
        <LiquidGlass
          lens
          variant="regular"
          lensOptions={{ bezel: 15, refraction: 0.95, dispersion: 5 }}
          style={{ "--lg-radius": "999px" } as React.CSSProperties}
          contentClassName="flex h-[52px] items-center justify-between gap-2 px-3 sm:h-[58px] sm:gap-3 sm:px-4"
        >
          <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
            <button
              type="button"
              onClick={() => onViewChange("overview")}
              className="inline-flex shrink-0 items-center gap-2 text-[var(--ink-primary)] focus-visible:outline-2 focus-visible:outline-[var(--cobalt)] sm:gap-2.5"
            >
              <BrandLogo size={24} />
              <span className="text-[15px] font-semibold tracking-[-0.025em] sm:text-[15.5px]">
                Landing
              </span>
            </button>

            <span className="hidden h-3.5 w-px bg-[var(--border-strong)] opacity-60 lg:inline-block" />

            <button
              type="button"
              onClick={onToggleLive}
              title={t("nav.liveTitle")}
              className="inline-flex h-[26px] shrink-0 items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-glass-chip)] px-2 text-[11px] text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-glass-chip-hover)] hover:text-[var(--ink-primary)] sm:px-2.5 sm:text-[11.5px]"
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
            className="hidden items-center gap-0.5 rounded-full bg-[var(--bg-glass-track)] p-[3px] md:inline-flex"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onViewChange(item.id)}
                  className={`relative inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[12.5px] font-medium transition-colors lg:px-3 lg:text-[13px] ${
                    active
                      ? "text-[var(--ink-primary)]"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="nav-active-pill"
                      transition={SPRING_SNAPPY}
                      className="liquid-glass-lens absolute inset-0 rounded-full"
                    />
                  )}
                  <Icon
                    size={13.5}
                    strokeWidth={active ? 2.1 : 1.8}
                    className={`relative z-10 shrink-0 ${
                      active ? "text-[var(--cobalt)]" : "opacity-70"
                    }`}
                  />
                  <span className="relative z-10 lg:hidden">{t(`nav.items.${item.id}.short`)}</span>
                  <span className="relative z-10 hidden lg:inline">
                    {t(`nav.items.${item.id}.label`)}
                  </span>
                </button>
              );
            })}
          </nav>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <div
              role="group"
              aria-label={t("nav.rangeAria")}
              className="hidden items-center rounded-full bg-[var(--bg-glass-track)] p-[2.5px] lg:inline-flex"
            >
              {RANGES.map((r) => {
                const active = range === r;
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => onRangeChange(r)}
                    className={`font-mono-num relative h-[25px] rounded-full px-2 text-[11px] font-medium transition-colors xl:px-2.5 ${
                      active
                        ? "text-[var(--ink-primary)]"
                        : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="range-active-pill"
                        transition={SPRING_SNAPPY}
                        className="liquid-glass-lens absolute inset-0 rounded-full"
                      />
                    )}
                    <span className="relative z-10">{r}</span>
                  </button>
                );
              })}
            </div>

            {isAdmin && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                onClick={onOpenNotifications}
                aria-label={t("notifications.navBtnAria")}
                className="relative hidden h-[30px] items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-glass-chip)] px-2.5 text-[12px] font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-glass-chip-hover)] hover:text-[var(--ink-primary)] sm:inline-flex"
              >
                <Bell size={13.5} strokeWidth={1.85} />
                {notificationCount > 0 && (
                  <span className="font-mono-num text-[11px] text-[var(--cobalt)]">
                    {notificationCount}
                  </span>
                )}
              </motion.button>
            )}

            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={onOpenAdmin}
              aria-label={t("nav.adminAria")}
              className={`inline-flex h-[30px] items-center gap-1.5 rounded-full border px-2 text-[12px] font-medium transition-colors sm:px-2.5 ${
                isAdmin
                  ? "border-[var(--jade)]/35 bg-[var(--jade-soft)] text-[var(--jade)]"
                  : "border-[var(--border-hairline)] bg-[var(--bg-glass-chip)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-glass-chip-hover)] hover:text-[var(--ink-primary)]"
              }`}
            >
              {isAdmin ? (
                <Unlock size={13.5} strokeWidth={1.9} />
              ) : (
                <Lock size={13.5} strokeWidth={1.8} />
              )}
              {isAdmin && <span className="hidden xl:inline">{t("nav.adminUnlocked")}</span>}
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={() => void i18n.changeLanguage(isZh ? "en" : "zh")}
              aria-label={t("nav.langAria")}
              className="inline-flex h-[30px] items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-glass-chip)] px-2 text-[12px] font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-glass-chip-hover)] hover:text-[var(--ink-primary)] sm:gap-1.5 sm:px-2.5"
            >
              <Languages size={14} strokeWidth={1.8} />
              <span className="font-mono-num">{t("nav.langSwitchLabel")}</span>
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={onToggleTheme}
              aria-label={t("nav.themeAria")}
              className="inline-flex h-[30px] items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-glass-chip)] px-2 text-[12px] font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-glass-chip-hover)] hover:text-[var(--ink-primary)] sm:px-2.5"
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={theme}
                  initial={{ rotate: -35, opacity: 0, scale: 0.7 }}
                  animate={{ rotate: 0, opacity: 1, scale: 1 }}
                  exit={{ rotate: 35, opacity: 0, scale: 0.7 }}
                  transition={{ duration: 0.16 }}
                  className="inline-flex items-center"
                >
                  {theme === "light" ? (
                    <Moon size={14} strokeWidth={1.8} />
                  ) : (
                    <Sun size={14} strokeWidth={1.8} />
                  )}
                </motion.span>
              </AnimatePresence>
              <span className="hidden xl:inline">
                {t(theme === "light" ? "nav.themeDark" : "nav.themeLight")}
              </span>
            </motion.button>
          </div>
        </LiquidGlass>
      </header>
      <nav
        aria-label={t("nav.mobileAria")}
        className="fixed right-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-3 z-40 md:hidden"
      >
        <LiquidGlass
          lens
          variant="regular"
          lensOptions={{ bezel: 14, refraction: 0.95, dispersion: 4 }}
          className="mx-auto max-w-md"
          style={{ "--lg-radius": "999px" } as React.CSSProperties}
          contentClassName="grid grid-cols-5 px-2.5 py-1.5"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onViewChange(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-full py-1 transition-colors ${
                  active ? "text-[var(--ink-primary)]" : "text-[var(--ink-muted)]"
                }`}
              >
                <span className="relative flex h-6 w-11 items-center justify-center">
                  {active && (
                    <motion.span
                      layoutId="mobile-nav-pill"
                      transition={SPRING_SNAPPY}
                      className="liquid-glass-lens absolute inset-0 rounded-full"
                    />
                  )}
                  <Icon
                    size={16}
                    strokeWidth={active ? 2.1 : 1.75}
                    className={active ? "relative z-10 text-[var(--cobalt)]" : "relative z-10"}
                  />
                </span>
                <span className="text-[10.5px] font-medium leading-tight">
                  {t(`nav.items.${item.id}.short`)}
                </span>
              </button>
            );
          })}
        </LiquidGlass>
      </nav>
    </>
  );
}
