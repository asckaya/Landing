import { LiquidGlassFilter } from "@sohumsuthar/liquid-glass";
import { useLiquidGlassEffects } from "@sohumsuthar/liquid-glass/hooks/useLiquidGlassEffects";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Globe } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Toaster, toast } from "sonner";
import type {
  BillingMode,
  CreateNotificationChannelRequest,
  CreateServiceRequest,
  NavView,
  TelemetrySnapshot,
  TimeRange,
  UpdateNotificationChannelRequest,
} from "../shared/types";
import {
  clearSignals,
  createNotificationChannel,
  createWebService,
  deleteNotificationChannel,
  deleteVpsNode,
  deleteWebService,
  fetchNotificationChannels,
  fetchTelemetry,
  patchNodeQuota,
  testNotificationChannel,
  triggerEdgeProbes,
  updateNotificationChannel,
} from "./api";
import { AdminModal } from "./components/AdminModal";
import { HeroHorizon } from "./components/HeroHorizon";
import { InspectorDrawer } from "./components/InspectorDrawer";
import { RegionBadge } from "./components/NodeEmblems";
import { NotificationDrawer } from "./components/NotificationDrawer";
import { QuotaSection } from "./components/QuotaSection";
import { SignalsSection } from "./components/SignalsSection";
import { TopNav } from "./components/TopNav";
import { VpsSection } from "./components/VpsSection";
import { WebSection } from "./components/WebSection";
import { localizeDemoSnapshot } from "./i18n";

const TELEMETRY_QUERY_KEY = ["telemetry"] as const;
const NOTIFICATIONS_QUERY_KEY = ["notifications"] as const;
const ADMIN_TOKEN_KEY = "landing-admin-token";

function formatClock(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `LANDING TELEMETRY · ${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function advanceDemoSnapshot(prev: TelemetrySnapshot): TelemetrySnapshot {
  let cpuSum = 0;
  const nextNodes = prev.nodes.map((n) => {
    const cpu = Math.max(7, Math.min(92, n.cpu + (Math.random() - 0.49) * 3.1));
    const ram = Math.max(22, Math.min(90, n.ram + (Math.random() - 0.5) * 0.7));
    const rx = Math.max(0.4, n.rx + (Math.random() - 0.5) * 1.5);
    const tx = Math.max(0.2, n.tx + (Math.random() - 0.5) * 0.8);
    const load1 = Math.max(0.05, Number((n.load[0] + (Math.random() - 0.5) * 0.05).toFixed(2)));
    cpuSum += cpu;
    return {
      ...n,
      cpu,
      ram,
      rx,
      tx,
      load: [load1, n.load[1], n.load[2]] as [number, number, number],
      cpuHist: [...n.cpuHist.slice(1), Number(cpu.toFixed(1))],
      ramHist: [...n.ramHist.slice(1), Number(ram.toFixed(1))],
      rxHist: [...n.rxHist.slice(1), Number(rx.toFixed(1))],
      txHist: [...n.txHist.slice(1), Number(tx.toFixed(1))],
    };
  });

  let okLatSum = 0;
  let okCount = 0;
  const nextServices = prev.services.map((s) => {
    const delta = s.status === "warn" ? (Math.random() - 0.48) * 18 : (Math.random() - 0.5) * 3.6;
    const floor = s.status === "warn" ? 210 : 8;
    const latency = Math.max(floor, Math.round(s.latency + delta));
    if (s.status === "ok") {
      okLatSum += latency;
      okCount++;
    }
    return {
      ...s,
      latency,
      p50Hist: [...s.p50Hist.slice(1), latency],
      p95Hist: [...s.p95Hist.slice(1), Math.round(latency * 1.55 + Math.random() * 8)],
    };
  });

  const nextCpuPoint = Number((cpuSum / Math.max(1, nextNodes.length)).toFixed(1));
  const nextLatPoint = Number((okLatSum / Math.max(1, okCount)).toFixed(1));

  return {
    ...prev,
    nodes: nextNodes,
    services: nextServices,
    horizonCpu: [...prev.horizonCpu.slice(1), nextCpuPoint],
    horizonLat: [...prev.horizonLat.slice(1), nextLatPoint],
  };
}

export function App() {
  const queryClient = useQueryClient();
  const { t, i18n } = useTranslation();
  useLiquidGlassEffects({ cursor: true, spotlight: false, reveal: false, scroll: false });
  const activeLang = i18n.resolvedLanguage ?? i18n.language;
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    if (typeof window === "undefined") return "light";
    const param = new URLSearchParams(window.location.search).get("theme");
    if (param === "dark" || param === "light") return param;
    return localStorage.getItem("landing-theme") === "dark" ? "dark" : "light";
  });
  const [adminToken, setAdminToken] = useState<string>(() =>
    typeof window !== "undefined" ? (localStorage.getItem(ADMIN_TOKEN_KEY) ?? "") : "",
  );
  const [adminUnlocked, setAdminUnlocked] = useState<boolean>(() =>
    typeof window !== "undefined" ? Boolean(localStorage.getItem(ADMIN_TOKEN_KEY)) : false,
  );
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [notifyDrawerOpen, setNotifyDrawerOpen] = useState(false);
  const [testingChannelId, setTestingChannelId] = useState<string | null>(null);
  const [view, setView] = useState<NavView>("overview");
  const [range, setRange] = useState<TimeRange>("1H");
  const [live, setLive] = useState(true);
  const [clockText, setClockText] = useState(() => formatClock(new Date()));
  const [drawer, setDrawer] = useState<{ type: "vps" | "web"; id: string } | null>(null);

  const showToast = useCallback(
    (text: string, variant: "default" | "success" | "error" = "default") => {
      if (variant === "success") toast.success(text);
      else if (variant === "error") toast.error(text);
      else toast(text);
    },
    [],
  );

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.classList.toggle("dark", theme === "dark");
    localStorage.setItem("landing-theme", theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "dark" ? "#090B10" : "#EEF2F7");
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = activeLang.startsWith("zh") ? "zh-CN" : "en";
    document.title = t("docTitle");
  }, [activeLang, t]);

  const { data: rawSnapshot } = useQuery({
    queryKey: TELEMETRY_QUERY_KEY,
    queryFn: fetchTelemetry,
    refetchInterval: (query) => {
      if (!live) return false;
      return query.state.data?.source === "d1" ? 10_000 : false;
    },
  });

  const { data: notificationChannels = [], isLoading: notificationsLoading } = useQuery({
    queryKey: [...NOTIFICATIONS_QUERY_KEY, adminToken],
    queryFn: () => fetchNotificationChannels(adminToken),
    enabled: adminUnlocked,
    retry: false,
  });

  const snapshot = useMemo(
    () => (rawSnapshot ? localizeDemoSnapshot(rawSnapshot, activeLang) : undefined),
    [rawSnapshot, activeLang],
  );

  useEffect(() => {
    const id = window.setInterval(() => {
      setClockText(formatClock(new Date()));
      if (!live) return;
      queryClient.setQueryData<TelemetrySnapshot>(TELEMETRY_QUERY_KEY, (prev) =>
        prev && prev.source === "demo" ? advanceDemoSnapshot(prev) : prev,
      );
    }, 2_000);
    return () => window.clearInterval(id);
  }, [live, queryClient]);

  const quotaMutation = useMutation({
    mutationFn: async ({
      nodeId,
      patch,
    }: {
      nodeId: string;
      patch: { billingMode?: BillingMode; alertThreshold?: number };
    }) => {
      const current = queryClient.getQueryData<TelemetrySnapshot>(TELEMETRY_QUERY_KEY);
      if (current?.source === "d1") {
        await patchNodeQuota(nodeId, patch, adminToken);
      }
    },
    onMutate: async ({ nodeId, patch }) => {
      await queryClient.cancelQueries({ queryKey: TELEMETRY_QUERY_KEY });
      const previous = queryClient.getQueryData<TelemetrySnapshot>(TELEMETRY_QUERY_KEY);
      let nodeName = nodeId;
      queryClient.setQueryData<TelemetrySnapshot>(TELEMETRY_QUERY_KEY, (prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          nodes: prev.nodes.map((n) => {
            if (n.id !== nodeId) return n;
            nodeName = n.name;
            return {
              ...n,
              billingMode: patch.billingMode ?? n.billingMode,
              alertThreshold: patch.alertThreshold ?? n.alertThreshold,
            };
          }),
        };
      });

      if (patch.billingMode) {
        showToast(
          t("toast.modeSwitched", {
            name: nodeName,
            mode: t(`billing.${patch.billingMode}.label`),
          }),
        );
      } else if (patch.alertThreshold !== undefined) {
        showToast(t("toast.thresholdSet", { name: nodeName, pct: patch.alertThreshold }));
      }

      return { previous };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previous) {
        queryClient.setQueryData(TELEMETRY_QUERY_KEY, ctx.previous);
      }
      showToast(t("toast.saveFailed"), "error");
    },
  });

  const probeMutation = useMutation({
    mutationFn: async () => {
      const current = queryClient.getQueryData<TelemetrySnapshot>(TELEMETRY_QUERY_KEY);
      if (current?.source === "d1") {
        const res = await triggerEdgeProbes(adminToken);
        await queryClient.invalidateQueries({ queryKey: TELEMETRY_QUERY_KEY });
        return t("toast.probedD1", { count: res.probed });
      }
      await new Promise((r) => setTimeout(r, 380));
      queryClient.setQueryData<TelemetrySnapshot>(TELEMETRY_QUERY_KEY, (prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          services: prev.services.map((s) => ({
            ...s,
            latency: Math.max(8, s.latency + Math.round((Math.random() - 0.5) * 6)),
          })),
        };
      });
      return t("toast.probedDemo", { count: current?.services.length ?? 8 });
    },
    onSuccess: (message) => showToast(message, "success"),
    onError: () => showToast(t("toast.probeFailed"), "error"),
  });

  const createServiceMutation = useMutation({
    mutationFn: async (body: CreateServiceRequest) => {
      await createWebService(body, adminToken);
      await queryClient.invalidateQueries({ queryKey: TELEMETRY_QUERY_KEY });
      return body.name;
    },
    onSuccess: (name) => showToast(t("toast.serviceAdded", { name }), "success"),
    onError: () => showToast(t("toast.serviceAddFailed"), "error"),
  });

  const deleteServiceMutation = useMutation({
    mutationFn: async ({ id, name }: { id: string; name: string }) => {
      await deleteWebService(id, adminToken);
      await queryClient.invalidateQueries({ queryKey: TELEMETRY_QUERY_KEY });
      return name;
    },
    onSuccess: (name) => {
      setDrawer(null);
      showToast(t("toast.serviceDeleted", { name }), "success");
    },
    onError: () => showToast(t("toast.deleteFailed"), "error"),
  });

  const deleteNodeMutation = useMutation({
    mutationFn: async ({ id, name }: { id: string; name: string }) => {
      await deleteVpsNode(id, adminToken);
      await queryClient.invalidateQueries({ queryKey: TELEMETRY_QUERY_KEY });
      return name;
    },
    onSuccess: (name) => {
      setDrawer(null);
      showToast(t("toast.nodeDeleted", { name }), "success");
    },
    onError: () => showToast(t("toast.deleteFailed"), "error"),
  });

  const clearSignalsMutation = useMutation({
    mutationFn: async () => {
      await clearSignals(adminToken);
      await queryClient.invalidateQueries({ queryKey: TELEMETRY_QUERY_KEY });
    },
    onSuccess: () => showToast(t("toast.signalsCleared"), "success"),
    onError: () => showToast(t("toast.clearFailed"), "error"),
  });

  const createNotificationMutation = useMutation({
    mutationFn: async (body: CreateNotificationChannelRequest) => {
      const created = await createNotificationChannel(body, adminToken);
      await queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_QUERY_KEY });
      return created.name;
    },
    onSuccess: (channelName) => showToast(t("toast.notifyAdded", { name: channelName }), "success"),
    onError: () => showToast(t("toast.notifyAddFailed"), "error"),
  });

  const updateNotificationMutation = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: UpdateNotificationChannelRequest }) => {
      await updateNotificationChannel(id, patch, adminToken);
      await queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_QUERY_KEY });
    },
    onSuccess: () => showToast(t("toast.notifyUpdated"), "success"),
    onError: () => showToast(t("toast.notifyUpdateFailed"), "error"),
  });

  const deleteNotificationMutation = useMutation({
    mutationFn: async ({ id, name }: { id: string; name: string }) => {
      await deleteNotificationChannel(id, adminToken);
      await queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_QUERY_KEY });
      return name;
    },
    onSuccess: (channelName) =>
      showToast(t("toast.notifyDeleted", { name: channelName }), "success"),
    onError: () => showToast(t("toast.deleteFailed"), "error"),
  });

  const testNotificationMutation = useMutation({
    mutationFn: async (id: string) => {
      setTestingChannelId(id);
      try {
        const res = await testNotificationChannel(id, adminToken);
        await queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_QUERY_KEY });
        return res;
      } finally {
        setTestingChannelId(null);
      }
    },
    onSuccess: (res) => {
      if (res.ok) {
        showToast(t("toast.notifyTestOk", { ms: res.latencyMs }), "success");
      } else {
        showToast(t("toast.notifyTestFailed", { reason: res.error || "Delivery failed" }), "error");
      }
    },
    onError: (err) =>
      showToast(
        t("toast.notifyTestFailed", {
          reason: err instanceof Error ? err.message : "Network error",
        }),
        "error",
      ),
  });

  const handleCopy = useCallback(
    (text: string, label: string) => {
      navigator.clipboard?.writeText(text).catch(() => {});
      if (text.includes("\n") || text.length > 56) {
        showToast(t("toast.copiedShort", { label }), "success");
      } else {
        showToast(t("toast.copied", { label, text }), "success");
      }
    },
    [showToast, t],
  );

  const handleViewChange = (next: NavView) => {
    setView(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="min-h-dvh">
      <LiquidGlassFilter />
      <div
        aria-hidden="true"
        className="scroll-edge-top pointer-events-none fixed top-0 right-0 left-0 z-30 h-16 opacity-80"
      />
      <TopNav
        view={view}
        onViewChange={handleViewChange}
        range={range}
        onRangeChange={(r) => {
          setRange(r);
          showToast(t("toast.rangeSwitched", { label: t(`rangeLabels.${r}`) }));
        }}
        live={live}
        onToggleLive={() => {
          setLive((prev) => {
            const next = !prev;
            showToast(t(next ? "toast.liveResumed" : "toast.livePaused"));
            return next;
          });
        }}
        theme={theme}
        onToggleTheme={() => setTheme((cur) => (cur === "light" ? "dark" : "light"))}
        dataSource={snapshot?.source ?? "demo"}
        isAdmin={adminUnlocked}
        notificationCount={notificationChannels.filter((c) => c.enabled).length}
        onOpenAdmin={() => setAdminModalOpen(true)}
        onOpenNotifications={() => setNotifyDrawerOpen(true)}
      />

      <main className="mx-auto flex max-w-[1240px] flex-col gap-7 px-3 pt-5 pb-24 sm:gap-9 sm:px-5 sm:pt-7 md:pb-16 lg:px-6">
        {!snapshot ? (
          <div className="surface-card flex h-44 items-center justify-center rounded-[22px] text-[13px] text-[var(--ink-muted)]">
            {t("loading")}
          </div>
        ) : (
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={view}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="flex flex-col gap-7 sm:gap-9"
            >
              {view === "overview" && (
                <HeroHorizon
                  clockText={clockText}
                  nodes={snapshot.nodes}
                  services={snapshot.services}
                  horizonCpu={snapshot.horizonCpu}
                  horizonLat={snapshot.horizonLat}
                  range={range}
                  onRangeChange={setRange}
                  theme={theme}
                  onInspect={(type, id) => setDrawer({ type, id })}
                />
              )}

              {(view === "overview" || view === "vps") && (
                <VpsSection
                  nodes={snapshot.nodes}
                  isAdmin={adminUnlocked}
                  onSelectNode={(id) => setDrawer({ type: "vps", id })}
                  onCopy={handleCopy}
                />
              )}

              {(view === "overview" || view === "quota") && (
                <QuotaSection
                  nodes={snapshot.nodes}
                  onSelectNode={(id) => setDrawer({ type: "vps", id })}
                />
              )}

              {(view === "overview" || view === "web") && (
                <WebSection
                  services={snapshot.services}
                  range={range}
                  probing={probeMutation.isPending}
                  isAdmin={adminUnlocked}
                  addingService={createServiceMutation.isPending}
                  onProbeNow={() => probeMutation.mutate()}
                  onAddService={async (body) => {
                    await createServiceMutation.mutateAsync(body);
                  }}
                  onSelectService={(id) => setDrawer({ type: "web", id })}
                />
              )}

              {(view === "overview" || view === "signals") && (
                <SignalsSection
                  signals={snapshot.signals}
                  expanded={view === "signals"}
                  isAdmin={adminUnlocked}
                  notificationCount={notificationChannels.filter((c) => c.enabled).length}
                  clearing={clearSignalsMutation.isPending}
                  onExpandAll={() => handleViewChange("signals")}
                  onOpenNotifications={() => setNotifyDrawerOpen(true)}
                  onClearSignals={() => clearSignalsMutation.mutate()}
                  onOpenTarget={(type, id) => setDrawer({ type, id })}
                />
              )}

              <footer className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--border-hairline)] pt-3.5 text-[12px] text-[var(--ink-muted)]">
                <div className="inline-flex items-center gap-1.5">
                  <Globe size={13} className="shrink-0 opacity-70" />
                  <span>{t(snapshot.source === "d1" ? "footer.d1" : "footer.demo")}</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {snapshot.nodes.length > 0 ? (
                    snapshot.nodes.map((n) => (
                      <RegionBadge key={n.id} iata={n.iata} location={n.location} size="sm" />
                    ))
                  ) : (
                    <span className="font-mono-num">EDGE</span>
                  )}
                </div>
              </footer>
            </motion.div>
          </AnimatePresence>
        )}
      </main>

      <InspectorDrawer
        target={drawer}
        nodes={snapshot?.nodes ?? []}
        services={snapshot?.services ?? []}
        range={range}
        theme={theme}
        isAdmin={adminUnlocked}
        onClose={() => setDrawer(null)}
        onCopy={handleCopy}
        onUpdateNodeQuota={(nodeId, patch) => quotaMutation.mutate({ nodeId, patch })}
        onDeleteNode={(id, name) => deleteNodeMutation.mutate({ id, name })}
        onDeleteService={(id, name) => deleteServiceMutation.mutate({ id, name })}
      />

      <NotificationDrawer
        open={notifyDrawerOpen && adminUnlocked}
        theme={theme}
        channels={notificationChannels}
        loading={notificationsLoading}
        creating={createNotificationMutation.isPending}
        testingId={testingChannelId}
        onClose={() => setNotifyDrawerOpen(false)}
        onCreate={async (body) => {
          await createNotificationMutation.mutateAsync(body);
        }}
        onUpdate={(id, patch) => updateNotificationMutation.mutate({ id, patch })}
        onDelete={(id, name) => deleteNotificationMutation.mutate({ id, name })}
        onTest={(id) => testNotificationMutation.mutate(id)}
      />

      <AdminModal
        open={adminModalOpen}
        isAdmin={adminUnlocked}
        theme={theme}
        onClose={() => setAdminModalOpen(false)}
        onUnlock={(token) => {
          setAdminToken(token);
          setAdminUnlocked(true);
          if (token) localStorage.setItem(ADMIN_TOKEN_KEY, token);
          showToast(t("toast.adminUnlocked"), "success");
        }}
        onLock={() => {
          setAdminToken("");
          setAdminUnlocked(false);
          setNotifyDrawerOpen(false);
          localStorage.removeItem(ADMIN_TOKEN_KEY);
          showToast(t("toast.adminLocked"));
        }}
      />

      <Toaster
        theme={theme}
        position="bottom-center"
        richColors
        toastOptions={{
          className: "landing-glass-toast font-sans text-[13px]",
        }}
      />
    </div>
  );
}
