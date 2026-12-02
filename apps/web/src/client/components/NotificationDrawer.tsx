import {
  AlertTriangle,
  Bell,
  BellRing,
  Building2,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Flame,
  Gauge,
  Globe,
  Loader2,
  type LucideIcon,
  Mail,
  MessageCircle,
  MessageSquare,
  Plus,
  Radio,
  Send,
  Server,
  Smartphone,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ALL_NOTIFICATION_EVENTS,
  type CreateNotificationChannelRequest,
  type NotificationChannelOptions,
  type NotificationChannelType,
  type NotificationChannelView,
  type NotificationEventType,
  type UpdateNotificationChannelRequest,
} from "../../shared/types";
import { cn } from "../utils/cn";
import { SPRING_GENTLE, SPRING_SNAPPY } from "./MotionPrimitives";

interface NotificationDrawerProps {
  open: boolean;
  theme: "light" | "dark";
  channels: NotificationChannelView[];
  loading: boolean;
  creating: boolean;
  testingId: string | null;
  onClose: () => void;
  onCreate: (body: CreateNotificationChannelRequest) => Promise<void>;
  onUpdate: (id: string, patch: UpdateNotificationChannelRequest) => void;
  onDelete: (id: string, name: string) => void;
  onTest: (id: string) => void;
}

const CHANNEL_META: Record<NotificationChannelType, { icon: LucideIcon; toneClass: string }> = {
  bark: {
    icon: Smartphone,
    toneClass: "border-[var(--carmine-border)] bg-[var(--carmine-soft)] text-[var(--carmine)]",
  },
  telegram: {
    icon: Send,
    toneClass: "border-[var(--cobalt-border)] bg-[var(--cobalt-soft)] text-[var(--cobalt)]",
  },
  discord: {
    icon: MessageSquare,
    toneClass: "border-[var(--violet-border)] bg-[var(--violet-soft)] text-[var(--violet)]",
  },
  feishu: {
    icon: MessageCircle,
    toneClass: "border-[var(--cobalt-border)] bg-[var(--cobalt-soft)] text-[var(--cobalt)]",
  },
  dingtalk: {
    icon: BellRing,
    toneClass: "border-[var(--cobalt-border)] bg-[var(--cobalt-soft)] text-[var(--cobalt)]",
  },
  wecombot: {
    icon: Building2,
    toneClass: "border-[var(--jade-border)] bg-[var(--jade-soft)] text-[var(--jade)]",
  },
  serverchan: {
    icon: Flame,
    toneClass: "border-[var(--amber-border)] bg-[var(--amber-soft)] text-[var(--amber)]",
  },
  pushplus: {
    icon: Mail,
    toneClass: "border-[var(--violet-border)] bg-[var(--violet-soft)] text-[var(--violet)]",
  },
  ntfy: {
    icon: Radio,
    toneClass: "border-[var(--jade-border)] bg-[var(--jade-soft)] text-[var(--jade)]",
  },
};

const CHANNEL_ORDER: NotificationChannelType[] = [
  "bark",
  "telegram",
  "discord",
  "feishu",
  "dingtalk",
  "wecombot",
  "serverchan",
  "pushplus",
  "ntfy",
];

const EVENT_ICONS: Record<NotificationEventType, LucideIcon> = {
  web_down: Globe,
  web_slow: Zap,
  vps_offline: Server,
  vps_quota: Gauge,
};

function formatShortTime(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function NotificationDrawer({
  open,
  theme,
  channels,
  loading,
  creating,
  testingId,
  onClose,
  onCreate,
  onUpdate,
  onDelete,
  onTest,
}: NotificationDrawerProps) {
  const { t } = useTranslation();
  const [showForm, setShowForm] = useState(false);
  const [channelType, setChannelType] = useState<NotificationChannelType>("bark");
  const [name, setName] = useState("");
  const [tokenInput, setTokenInput] = useState("");
  const [tgToken, setTgToken] = useState("");
  const [tgChatId, setTgChatId] = useState("");
  const [barkGroup, setBarkGroup] = useState("Landing");
  const [barkSound, setBarkSound] = useState("");
  const [barkIcon, setBarkIcon] = useState(() =>
    typeof window !== "undefined" && window.location.protocol === "https:"
      ? `${window.location.origin}/icon.png`
      : "",
  );
  const [ntfyAccessToken, setNtfyAccessToken] = useState("");
  const [showSecret, setShowSecret] = useState(false);
  const [events, setEvents] = useState<NotificationEventType[]>([...ALL_NOTIFICATION_EVENTS]);
  const [cooldownMin, setCooldownMin] = useState("30");
  const [confirmDeleteId, setConfirmDeleteId] = useState("");

  useEffect(() => {
    if (!open) return;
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
  }, [open, onClose]);

  useEffect(() => {
    if (!confirmDeleteId) return;
    const timer = window.setTimeout(() => setConfirmDeleteId(""), 3500);
    return () => window.clearTimeout(timer);
  }, [confirmDeleteId]);

  const toggleEvent = (ev: NotificationEventType) => {
    setEvents((prev) => {
      if (prev.includes(ev)) {
        return prev.length > 1 ? prev.filter((item) => item !== ev) : prev;
      }
      return [...prev, ev];
    });
  };

  const resetForm = () => {
    setName("");
    setTokenInput("");
    setTgToken("");
    setTgChatId("");
    setBarkGroup("Landing");
    setBarkSound("");
    setBarkIcon(
      typeof window !== "undefined" && window.location.protocol === "https:"
        ? `${window.location.origin}/icon.png`
        : "",
    );
    setNtfyAccessToken("");
    setShowSecret(false);
    setEvents([...ALL_NOTIFICATION_EVENTS]);
    setCooldownMin("30");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) return;

    const finalToken =
      channelType === "telegram" ? `${tgToken.trim()}#${tgChatId.trim()}` : tokenInput.trim();
    if (channelType === "telegram" ? !tgToken.trim() || !tgChatId.trim() : !finalToken) {
      return;
    }

    const cooldown = Math.max(1, Math.min(1440, Math.round(Number(cooldownMin) || 30)));
    let options: NotificationChannelOptions;
    if (channelType === "bark") {
      const barkOpts = {
        ...(barkGroup.trim() ? { group: barkGroup.trim() } : {}),
        ...(barkSound.trim() ? { sound: barkSound.trim() } : {}),
        ...(barkIcon.trim() ? { icon: barkIcon.trim() } : {}),
      };
      if (Object.keys(barkOpts).length > 0) options = { bark: barkOpts };
    } else if (channelType === "ntfy" && ntfyAccessToken.trim()) {
      options = { ntfy: { accessToken: ntfyAccessToken.trim() } };
    }

    await onCreate({
      type: channelType,
      name: trimmedName,
      token: finalToken,
      ...(options ? { options } : {}),
      enabled: true,
      events,
      cooldownMin: cooldown,
    });
    resetForm();
    setShowForm(false);
  };

  const formExpanded = showForm || (!loading && channels.length === 0);
  const nonTelegramType = channelType === "telegram" ? "bark" : channelType;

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
        aria-label={t("notifications.aria")}
        aria-hidden={!open}
        className={`liquid-glass-modal fixed z-50 flex flex-col transition-transform duration-[340ms] ease-[cubic-bezier(0.22,1,0.36,1)]
          inset-x-0 bottom-0 max-h-[90dvh] rounded-t-[28px]
          md:inset-y-3 md:right-3 md:left-auto md:max-h-none md:w-[490px] md:rounded-[28px] lg:w-[540px]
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

        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[var(--border-hairline)] px-4 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--cobalt-border)] bg-[var(--cobalt-soft)] text-[var(--cobalt)]">
              <BellRing size={17} strokeWidth={1.9} />
            </span>
            <div className="min-w-0">
              <h3 className="m-0 text-[16.5px] font-semibold tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[17.5px]">
                {t("notifications.title")}
              </h3>
              <p className="m-0 mt-0.5 text-[11.5px] leading-[1.45] text-[var(--ink-secondary)]">
                {t("notifications.subtitle")}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("notifications.closeAria")}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--bg-recessed)] text-[var(--ink-secondary)] transition-colors hover:bg-[var(--border-hairline)] hover:text-[var(--ink-primary)]"
          >
            <X size={16} />
          </button>
        </div>

        <div className="safe-pb flex flex-1 flex-col gap-4 overflow-y-auto px-4 py-4 sm:gap-5 sm:px-6 sm:py-5">
          {channels.length > 0 && (
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono-num text-[11.5px] text-[var(--ink-muted)]">
                {channels.filter((c) => c.enabled).length} / {channels.length}{" "}
                {t("notifications.enabledLabel")}
              </span>
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => setShowForm((prev) => !prev)}
                className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--cobalt)] px-3.5 text-[12px] font-medium text-white transition-opacity hover:opacity-90"
              >
                <Plus size={13.5} />
                <span>{t("notifications.addBtn")}</span>
              </motion.button>
            </div>
          )}

          <AnimatePresence initial={false}>
            {formExpanded && (
              <motion.form
                key="add-channel-form"
                initial={{ opacity: 0, height: 0, y: -6 }}
                animate={{ opacity: 1, height: "auto", y: 0 }}
                exit={{ opacity: 0, height: 0, y: -6 }}
                transition={SPRING_GENTLE}
                onSubmit={(e) => void handleSubmit(e)}
                className="shrink-0 overflow-hidden"
              >
                <div className="flex flex-col gap-3.5 rounded-[20px] border border-[var(--border-subtle)] bg-[var(--bg-surface-hover)] p-4">
                  <div
                    role="group"
                    aria-label={t("notifications.aria")}
                    className="grid grid-cols-3 gap-1.5 rounded-[16px] bg-[var(--bg-recessed)] p-1.5"
                  >
                    {CHANNEL_ORDER.map((id) => {
                      const Icon = CHANNEL_META[id].icon;
                      const active = channelType === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => {
                            setChannelType(id);
                            setTokenInput("");
                          }}
                          className={`relative inline-flex h-[30px] items-center justify-center gap-1.5 rounded-full px-2 text-[11.5px] font-medium transition-colors sm:text-[12px] ${
                            active
                              ? "text-[var(--ink-primary)]"
                              : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="notify-channel-type"
                              transition={SPRING_SNAPPY}
                              className="liquid-glass-lens absolute inset-0 rounded-full"
                            />
                          )}
                          <Icon
                            size={12.5}
                            strokeWidth={2}
                            className={`relative z-10 shrink-0 ${
                              active ? "text-[var(--cobalt)]" : "opacity-75"
                            }`}
                          />
                          <span className="relative z-10 truncate">
                            {t(`notifications.types.${id}`)}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <label className="flex flex-col gap-1 text-[11.5px] text-[var(--ink-muted)]">
                    <span>{t("notifications.fieldName")}</span>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={t("notifications.fieldNamePlaceholder", {
                        platform: t(`notifications.types.${channelType}`),
                      })}
                      className="h-9 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-[12.5px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--cobalt)] focus:outline-none"
                    />
                  </label>

                  {channelType === "telegram" ? (
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <label className="flex flex-col gap-1 text-[11.5px] text-[var(--ink-muted)]">
                        <span>{t("notifications.fieldTgToken")}</span>
                        <div className="relative flex items-center">
                          <input
                            type={showSecret ? "text" : "password"}
                            required
                            autoComplete="off"
                            value={tgToken}
                            onChange={(e) => setTgToken(e.target.value)}
                            placeholder={t("notifications.fieldTgTokenPlaceholder")}
                            className="font-mono-num h-9 w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] pr-9 pl-3 text-[12px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--cobalt)] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setShowSecret((prev) => !prev)}
                            className="absolute right-2.5 text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                            aria-label="Toggle token visibility"
                          >
                            {showSecret ? <EyeOff size={14} /> : <Eye size={14} />}
                          </button>
                        </div>
                      </label>
                      <label className="flex flex-col gap-1 text-[11.5px] text-[var(--ink-muted)]">
                        <span>{t("notifications.fieldTgChatId")}</span>
                        <input
                          type="text"
                          required
                          value={tgChatId}
                          onChange={(e) => setTgChatId(e.target.value)}
                          placeholder={t("notifications.fieldTgChatIdPlaceholder")}
                          className="font-mono-num h-9 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-[12px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--cobalt)] focus:outline-none"
                        />
                      </label>
                    </div>
                  ) : (
                    <label className="flex flex-col gap-1 text-[11.5px] text-[var(--ink-muted)]">
                      <span>{t(`notifications.fieldToken.${nonTelegramType}`)}</span>
                      <div className="relative flex items-center">
                        <input
                          type={showSecret || channelType === "ntfy" ? "text" : "password"}
                          required
                          autoComplete="off"
                          value={tokenInput}
                          onChange={(e) => setTokenInput(e.target.value)}
                          placeholder={t(`notifications.fieldTokenPlaceholder.${nonTelegramType}`)}
                          className="font-mono-num h-9 w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] pr-9 pl-3 text-[12px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--cobalt)] focus:outline-none"
                        />
                        {channelType !== "ntfy" && (
                          <button
                            type="button"
                            onClick={() => setShowSecret((prev) => !prev)}
                            className="absolute right-2.5 text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                            aria-label="Toggle token visibility"
                          >
                            {showSecret ? <EyeOff size={14} /> : <Eye size={14} />}
                          </button>
                        )}
                      </div>
                      <span className="text-[11px] leading-[1.45] opacity-85">
                        {t(`notifications.fieldTokenHint.${nonTelegramType}`)}
                      </span>
                    </label>
                  )}

                  {channelType === "bark" && (
                    <>
                      <div className="grid grid-cols-2 gap-2.5">
                        <label className="flex flex-col gap-1 text-[11.5px] text-[var(--ink-muted)]">
                          <span>{t("notifications.fieldBarkGroup")}</span>
                          <input
                            type="text"
                            value={barkGroup}
                            onChange={(e) => setBarkGroup(e.target.value)}
                            placeholder="Landing"
                            className="h-9 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-[12.5px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--cobalt)] focus:outline-none"
                          />
                        </label>
                        <label className="flex flex-col gap-1 text-[11.5px] text-[var(--ink-muted)]">
                          <span>{t("notifications.fieldBarkSound")}</span>
                          <input
                            type="text"
                            value={barkSound}
                            onChange={(e) => setBarkSound(e.target.value)}
                            placeholder="minuet"
                            className="font-mono-num h-9 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-[12.5px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--cobalt)] focus:outline-none"
                          />
                        </label>
                      </div>
                      <label className="flex flex-col gap-1 text-[11.5px] text-[var(--ink-muted)]">
                        <span>{t("notifications.fieldBarkIcon")}</span>
                        <div className="flex items-center gap-2">
                          <img
                            src={barkIcon.trim() || "/icon.png"}
                            alt="Bark icon"
                            className="h-9 w-9 shrink-0 rounded-[10px] border border-[var(--border-hairline)] object-cover"
                          />
                          <input
                            type="url"
                            value={barkIcon}
                            onChange={(e) => setBarkIcon(e.target.value)}
                            placeholder={t("notifications.fieldBarkIconPlaceholder")}
                            className="font-mono-num h-9 min-w-0 flex-1 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-[12px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--cobalt)] focus:outline-none"
                          />
                        </div>
                      </label>
                    </>
                  )}

                  {channelType === "ntfy" && (
                    <label className="flex flex-col gap-1 text-[11.5px] text-[var(--ink-muted)]">
                      <span>{t("notifications.fieldNtfyAccessToken")}</span>
                      <input
                        type="password"
                        autoComplete="off"
                        value={ntfyAccessToken}
                        onChange={(e) => setNtfyAccessToken(e.target.value)}
                        placeholder={t("notifications.fieldNtfyAccessTokenPlaceholder")}
                        className="font-mono-num h-9 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-[12px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--cobalt)] focus:outline-none"
                      />
                    </label>
                  )}

                  <div className="flex flex-col gap-1.5">
                    <span className="text-[11.5px] text-[var(--ink-muted)]">
                      {t("notifications.fieldEvents")}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {ALL_NOTIFICATION_EVENTS.map((ev) => {
                        const selected = events.includes(ev);
                        const EvIcon = EVENT_ICONS[ev];
                        return (
                          <button
                            key={ev}
                            type="button"
                            onClick={() => toggleEvent(ev)}
                            className={cn(
                              "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[11.5px] font-medium transition-colors",
                              selected
                                ? "border-[var(--cobalt-border)] bg-[var(--cobalt-soft)] text-[var(--cobalt)]"
                                : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]",
                            )}
                          >
                            <EvIcon size={11.5} strokeWidth={2} />
                            <span>{t(`notifications.events.${ev}`)}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-end justify-between gap-3 border-t border-[var(--border-subtle)] pt-3">
                    <label className="flex items-center gap-2 text-[11.5px] text-[var(--ink-secondary)]">
                      <Clock size={12.5} className="text-[var(--ink-muted)]" />
                      <span>{t("notifications.fieldCooldown")}</span>
                      <input
                        type="number"
                        min={1}
                        max={1440}
                        value={cooldownMin}
                        onChange={(e) => setCooldownMin(e.target.value)}
                        className="font-mono-num h-8 w-16 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-center text-[12px] text-[var(--ink-primary)] focus:border-[var(--cobalt)] focus:outline-none"
                      />
                    </label>
                    <div className="flex items-center gap-2">
                      {channels.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowForm(false)}
                          className="h-8 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 text-[12px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                        >
                          {t("notifications.cancelBtn")}
                        </button>
                      )}
                      <button
                        type="submit"
                        disabled={creating}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--cobalt)] px-4 text-[12px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60"
                      >
                        {creating && <Loader2 size={12.5} className="animate-spin" />}
                        <span>{t("notifications.saveBtn")}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </motion.form>
            )}
          </AnimatePresence>

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-[12.5px] text-[var(--ink-muted)]">
              <Loader2 size={15} className="animate-spin" />
              <span>{t("loading")}</span>
            </div>
          ) : channels.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-[18px] border border-dashed border-[var(--border-hairline)] px-4 py-6 text-center">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[var(--bg-recessed)] text-[var(--ink-muted)]">
                <Bell size={16} />
              </span>
              <div className="text-[13px] font-medium text-[var(--ink-primary)]">
                {t("notifications.emptyTitle")}
              </div>
              <p className="m-0 max-w-sm text-[11.5px] leading-[1.55] text-[var(--ink-muted)]">
                {t("notifications.emptyDesc")}
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {channels.map((ch) => {
                const meta = CHANNEL_META[ch.type] ?? CHANNEL_META.bark;
                const TypeIcon = meta.icon;
                const isTesting = testingId === ch.id;
                const isConfirmDelete = confirmDeleteId === ch.id;

                return (
                  <div
                    key={ch.id}
                    className={cn(
                      "flex flex-col gap-3 rounded-[18px] border border-[var(--border-subtle)] bg-[var(--bg-surface-hover)] p-4 transition-opacity",
                      !ch.enabled && "opacity-70",
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={cn(
                            "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border",
                            meta.toneClass,
                          )}
                        >
                          <TypeIcon size={15} strokeWidth={1.9} />
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-[13.5px] font-semibold text-[var(--ink-primary)]">
                              {ch.name}
                            </span>
                            <span className="font-mono-num shrink-0 rounded-full bg-[var(--bg-recessed)] px-2 py-0.5 text-[10px] font-medium text-[var(--ink-secondary)]">
                              {t(`notifications.types.${ch.type}`)}
                            </span>
                          </div>
                          <div className="font-mono-num mt-0.5 truncate text-[11.5px] text-[var(--ink-muted)]">
                            {ch.targetPreview}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={ch.enabled}
                        onClick={() => onUpdate(ch.id, { enabled: !ch.enabled })}
                        className={cn(
                          "relative inline-flex h-6 w-10 shrink-0 items-center rounded-full p-0.5 transition-colors",
                          ch.enabled ? "bg-[var(--jade)]" : "bg-[var(--bg-recessed)]",
                        )}
                      >
                        <span
                          className={cn(
                            "h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200",
                            ch.enabled ? "translate-x-4" : "translate-x-0",
                          )}
                        />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {ch.events.map((ev) => {
                        const EvIcon = EVENT_ICONS[ev];
                        return (
                          <span
                            key={ev}
                            className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-surface)] px-2 py-0.5 text-[10.5px] text-[var(--ink-secondary)]"
                          >
                            <EvIcon size={10} className="opacity-70" />
                            <span>{t(`notifications.events.${ev}`)}</span>
                          </span>
                        );
                      })}
                      <span className="font-mono-num inline-flex items-center gap-1 rounded-full bg-[var(--bg-recessed)] px-2 py-0.5 text-[10.5px] text-[var(--ink-muted)]">
                        <Clock size={10} />
                        <span>{t("notifications.cooldownBadge", { min: ch.cooldownMin })}</span>
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5">
                      <div className="min-w-0 flex-1 text-[11px]">
                        {ch.lastError ? (
                          <span className="inline-flex items-center gap-1 text-[var(--carmine)]">
                            <AlertTriangle size={11.5} className="shrink-0" />
                            <span className="truncate">
                              {t("notifications.lastError", { error: ch.lastError })}
                            </span>
                          </span>
                        ) : ch.lastSentAt > 0 ? (
                          <span className="font-mono-num inline-flex items-center gap-1 text-[var(--jade)]">
                            <CheckCircle2 size={11.5} className="shrink-0" />
                            <span>
                              {t("notifications.lastSent", {
                                time: formatShortTime(ch.lastSentAt),
                              })}
                            </span>
                          </span>
                        ) : (
                          <span className="text-[var(--ink-muted)]">
                            {t("notifications.neverSent")}
                          </span>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isTesting}
                          onClick={() => onTest(ch.id)}
                          className="inline-flex h-7 items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-[11.5px] font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] disabled:opacity-60"
                        >
                          {isTesting ? (
                            <Loader2 size={11.5} className="animate-spin" />
                          ) : (
                            <Send size={11.5} />
                          )}
                          <span>
                            {t(isTesting ? "notifications.testingBtn" : "notifications.testBtn")}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (isConfirmDelete) {
                              setConfirmDeleteId("");
                              onDelete(ch.id, ch.name);
                            } else {
                              setConfirmDeleteId(ch.id);
                            }
                          }}
                          className={cn(
                            "inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11.5px] font-medium transition-colors",
                            isConfirmDelete
                              ? "bg-[var(--carmine)] text-white"
                              : "bg-[var(--bg-recessed)] text-[var(--ink-secondary)] hover:text-[var(--carmine)]",
                          )}
                        >
                          <Trash2 size={11.5} />
                          {isConfirmDelete && <span>{t("notifications.deleteConfirm")}</span>}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
