import { asc, eq, inArray } from "drizzle-orm";
import pushoo, { type NoticeOptions } from "pushoo";
import {
  ALL_NOTIFICATION_EVENTS,
  ALL_NOTIFICATION_PLATFORMS,
  type CreateNotificationChannelRequest,
  type NotificationChannelOptions,
  type NotificationChannelType,
  type NotificationChannelView,
  type NotificationEventType,
  type NotificationTestResult,
  type UpdateNotificationChannelRequest,
} from "../shared/types";
import { createDb, pruneSignals } from "./db";
import { alertStates, nodes, notificationChannels, signals } from "./schema";

const DELIVERY_TIMEOUT_MS = 8_000;
const VPS_OFFLINE_THRESHOLD_MS = 120_000;
const BYTES_PER_GB = 1024 ** 3;
const BYTES_PER_TB = 1024 ** 4;
const SITE_ORIGIN_META_KEY = "meta:site_origin";
const VALID_EVENTS = new Set<string>(ALL_NOTIFICATION_EVENTS);
const VALID_PLATFORMS = new Set<string>(ALL_NOTIFICATION_PLATFORMS);

let cachedSiteOrigin = "";

function extractPublicOrigin(rawUrl?: string): string {
  if (!rawUrl) return "";
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== "https:") return "";
    const host = u.hostname.toLowerCase();
    if (
      !host ||
      host === "localhost" ||
      host.endsWith(".localhost") ||
      host.endsWith(".local") ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host)
    ) {
      return "";
    }
    return u.origin;
  } catch {
    return "";
  }
}

export async function rememberSiteOrigin(d1: D1Database, rawUrl?: string): Promise<string> {
  const origin = extractPublicOrigin(rawUrl);
  if (!origin) return cachedSiteOrigin;
  if (origin === cachedSiteOrigin) return origin;
  cachedSiteOrigin = origin;
  try {
    const orm = createDb(d1);
    await orm
      .insert(alertStates)
      .values({
        key: SITE_ORIGIN_META_KEY,
        active: 0,
        lastNotifiedAt: Date.now(),
        lastLevel: "ok",
        cycleKey: origin,
      })
      .onConflictDoUpdate({
        target: alertStates.key,
        set: {
          cycleKey: origin,
          lastNotifiedAt: Date.now(),
        },
      });
  } catch {
    // non-fatal metadata write
  }
  return origin;
}

async function resolveSiteOrigin(d1: D1Database, explicitUrl?: string): Promise<string> {
  const fromExplicit = extractPublicOrigin(explicitUrl);
  if (fromExplicit) {
    await rememberSiteOrigin(d1, fromExplicit);
    return fromExplicit;
  }
  if (cachedSiteOrigin) return cachedSiteOrigin;
  try {
    const orm = createDb(d1);
    const rows = await orm
      .select({ cycleKey: alertStates.cycleKey })
      .from(alertStates)
      .where(eq(alertStates.key, SITE_ORIGIN_META_KEY))
      .limit(1);
    const stored = extractPublicOrigin(rows[0]?.cycleKey);
    if (stored) cachedSiteOrigin = stored;
    return stored;
  } catch {
    return "";
  }
}

export interface DispatchMessage {
  eventType: NotificationEventType | "test";
  eventName:
    | "web.down"
    | "web.slow"
    | "web.recovered"
    | "vps.offline"
    | "vps.online"
    | "vps.quota"
    | "test";
  level: "ok" | "warn" | "alert";
  title: string;
  detail: string;
  targetType: "web" | "vps" | "system";
  targetId: string;
  targetLabel: string;
  ts: number;
  serviceName?: string;
}

interface StoredChannelConfig {
  token: string;
  options?: NotificationChannelOptions;
}

interface StoredChannel {
  id: string;
  name: string;
  type: NotificationChannelType;
  enabled: boolean;
  config: StoredChannelConfig;
  events: NotificationEventType[];
  cooldownMin: number;
  lastSentAt: number;
  lastError: string;
  createdAt: number;
}

function parseStoredConfig(raw: string): StoredChannelConfig | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const obj = parsed as Record<string, unknown>;
    if (typeof obj.token !== "string" || !obj.token.trim()) return null;
    return {
      token: obj.token,
      options:
        obj.options && typeof obj.options === "object"
          ? (obj.options as NotificationChannelOptions)
          : undefined,
    };
  } catch {
    return null;
  }
}

function parseEvents(raw: string): NotificationEventType[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...ALL_NOTIFICATION_EVENTS];
    const filtered = parsed.filter(
      (item): item is NotificationEventType => typeof item === "string" && VALID_EVENTS.has(item),
    );
    return filtered.length > 0 ? filtered : [...ALL_NOTIFICATION_EVENTS];
  } catch {
    return [...ALL_NOTIFICATION_EVENTS];
  }
}

function maskToken(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length <= 6) return "••••";
  return `${trimmed.slice(0, 3)}••••${trimmed.slice(-3)}`;
}

function normalizeToken(type: NotificationChannelType, rawToken: string): string {
  const trimmed = rawToken.trim();
  if (type === "bark" && /^https?:\/\//i.test(trimmed)) {
    const cleaned = trimmed.replace(/\/+$/, "");
    try {
      const u = new URL(cleaned);
      const segments = u.pathname.split("/").filter(Boolean);
      if (u.hostname === "api.day.app" && segments.length > 1) {
        return `${u.origin}/${segments[0]}`;
      }
      return cleaned;
    } catch {
      return cleaned;
    }
  }
  return trimmed;
}

function buildTargetPreview(type: NotificationChannelType, token: string): string {
  const trimmed = token.trim();
  if (type === "telegram") {
    const [, chatId = ""] = trimmed.split("#");
    const maskedChat =
      chatId.length > 7 ? `${chatId.slice(0, 4)}•••${chatId.slice(-3)}` : chatId || "chat";
    return `Chat ${maskedChat}`;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const u = new URL(trimmed);
      const segments = u.pathname.split("/").filter(Boolean);
      const last = segments[segments.length - 1] ?? "";
      return last ? `${u.host}/${maskToken(last)}` : u.host;
    } catch {
      return maskToken(trimmed);
    }
  }
  if (type === "bark") return `api.day.app/${maskToken(trimmed)}`;
  if (type === "ntfy") return `ntfy.sh/${trimmed}`;
  return maskToken(trimmed);
}

function toStoredChannel(row: typeof notificationChannels.$inferSelect): StoredChannel | null {
  if (!VALID_PLATFORMS.has(row.type)) return null;
  const cfg = parseStoredConfig(row.configJson);
  if (!cfg) return null;
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    enabled: row.enabled === 1,
    config: cfg,
    events: parseEvents(row.eventsJson),
    cooldownMin: Math.max(1, row.cooldownMin),
    lastSentAt: row.lastSentAt,
    lastError: row.lastError,
    createdAt: row.createdAt,
  };
}

function toChannelView(ch: StoredChannel): NotificationChannelView {
  return {
    id: ch.id,
    name: ch.name,
    type: ch.type,
    enabled: ch.enabled,
    targetPreview: buildTargetPreview(ch.type, ch.config.token),
    events: ch.events,
    cooldownMin: ch.cooldownMin,
    lastSentAt: ch.lastSentAt,
    lastError: ch.lastError,
    createdAt: ch.createdAt,
  };
}

function levelBadge(
  level: DispatchMessage["level"],
  eventName: DispatchMessage["eventName"],
): string {
  if (eventName === "test") return "🔔";
  if (level === "alert") return "🔴";
  if (level === "warn") return "🟠";
  return "🟢";
}

function formatUtcTime(ts: number): string {
  return new Date(ts)
    .toISOString()
    .replace("T", " ")
    .replace(/\.\d{3}Z$/, " UTC");
}

function extractPushooError(result: unknown): string | null {
  if (!result || typeof result !== "object") return null;
  const obj = result as Record<string, unknown>;
  if (obj.error instanceof Error) return obj.error.message.slice(0, 160);
  if (typeof obj.error === "string" && obj.error) return obj.error.slice(0, 160);
  if (obj.ok === false) {
    return typeof obj.description === "string"
      ? obj.description.slice(0, 160)
      : "Provider rejected";
  }
  if (typeof obj.errcode === "number" && obj.errcode !== 0) {
    return typeof obj.errmsg === "string"
      ? `${obj.errcode}: ${obj.errmsg}`.slice(0, 160)
      : `Error ${obj.errcode}`;
  }
  if (typeof obj.code === "number" && obj.code !== 0 && obj.code !== 200) {
    const msg =
      typeof obj.message === "string"
        ? obj.message
        : typeof obj.msg === "string"
          ? obj.msg
          : `Error ${obj.code}`;
    return msg.slice(0, 160);
  }
  return null;
}

async function deliverToChannel(
  channel: StoredChannel,
  msg: DispatchMessage,
  siteOrigin = "",
): Promise<NotificationTestResult> {
  const start = performance.now();
  const appName = msg.serviceName ?? "Landing";
  const badge = levelBadge(msg.level, msg.eventName);
  const title = `${badge} ${msg.title}`;
  const content = [
    `Target: ${msg.targetLabel}`,
    msg.detail,
    `${appName} · ${formatUtcTime(msg.ts)}`,
  ].join("\n");
  const defaultIconUrl = siteOrigin ? `${siteOrigin}/icon.png` : "";

  const options: NoticeOptions = {};
  if (channel.type === "bark") {
    const icon = channel.config.options?.bark?.icon?.trim() || defaultIconUrl;
    const clickUrl = channel.config.options?.bark?.url?.trim() || siteOrigin;
    options.bark = {
      group: channel.config.options?.bark?.group?.trim() || appName,
      level: msg.level === "alert" ? "timeSensitive" : "active",
      ...(icon ? { icon } : {}),
      ...(clickUrl ? { url: clickUrl } : {}),
      ...(channel.config.options?.bark?.sound?.trim()
        ? { sound: channel.config.options.bark.sound.trim() }
        : {}),
    };
  } else if (channel.type === "ntfy") {
    options.ntfy = {
      priority: msg.level === "alert" ? "high" : msg.level === "warn" ? "default" : "low",
      ...(siteOrigin ? { click: siteOrigin } : {}),
      ...(channel.config.options?.ntfy?.accessToken?.trim()
        ? { accessToken: channel.config.options.ntfy.accessToken.trim() }
        : {}),
    };
  } else if (channel.type === "discord") {
    options.discord = {
      userName: appName,
      ...(defaultIconUrl ? { avatarUrl: defaultIconUrl } : {}),
    };
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = await Promise.race([
      pushoo(channel.type, {
        token: channel.config.token,
        title,
        content,
        options,
      }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Delivery timed out")), DELIVERY_TIMEOUT_MS);
      }),
    ]);

    const latencyMs = Math.max(1, Math.round(performance.now() - start));
    const providerError = extractPushooError(result);
    if (providerError) {
      return { ok: false, latencyMs, error: providerError };
    }
    return { ok: true, latencyMs };
  } catch (err) {
    const latencyMs = Math.max(1, Math.round(performance.now() - start));
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, latencyMs, error: message.slice(0, 160) };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function listNotificationChannels(d1: D1Database): Promise<NotificationChannelView[]> {
  const orm = createDb(d1);
  const rows = await orm
    .select()
    .from(notificationChannels)
    .orderBy(asc(notificationChannels.createdAt));

  return rows
    .map(toStoredChannel)
    .filter((ch): ch is StoredChannel => ch !== null)
    .map(toChannelView);
}

export async function createNotificationChannel(
  d1: D1Database,
  input: CreateNotificationChannelRequest,
): Promise<NotificationChannelView> {
  const orm = createDb(d1);
  const id = `ntf-${crypto.randomUUID().slice(0, 8)}`;
  const now = Date.now();
  const enabled = input.enabled ?? true;
  const events = input.events ?? [...ALL_NOTIFICATION_EVENTS];
  const cooldownMin = input.cooldownMin ?? 30;
  const config: StoredChannelConfig = {
    token: normalizeToken(input.type, input.token),
    ...(input.options ? { options: input.options } : {}),
  };

  await orm.insert(notificationChannels).values({
    id,
    name: input.name.trim(),
    type: input.type,
    enabled: enabled ? 1 : 0,
    configJson: JSON.stringify(config),
    eventsJson: JSON.stringify(events),
    cooldownMin,
    lastSentAt: 0,
    lastError: "",
    createdAt: now,
  });

  return toChannelView({
    id,
    name: input.name.trim(),
    type: input.type,
    enabled,
    config,
    events,
    cooldownMin,
    lastSentAt: 0,
    lastError: "",
    createdAt: now,
  });
}

export async function updateNotificationChannel(
  d1: D1Database,
  id: string,
  patch: UpdateNotificationChannelRequest,
): Promise<boolean> {
  const orm = createDb(d1);
  const updates: Partial<typeof notificationChannels.$inferInsert> = {};
  if (patch.name !== undefined) updates.name = patch.name.trim();
  if (patch.enabled !== undefined) updates.enabled = patch.enabled ? 1 : 0;
  if (patch.events !== undefined) updates.eventsJson = JSON.stringify(patch.events);
  if (patch.cooldownMin !== undefined) updates.cooldownMin = patch.cooldownMin;
  if (Object.keys(updates).length === 0) return false;

  const res = await orm
    .update(notificationChannels)
    .set(updates)
    .where(eq(notificationChannels.id, id));
  return (res.meta.changes ?? 0) > 0;
}

export async function deleteNotificationChannel(d1: D1Database, id: string): Promise<boolean> {
  const orm = createDb(d1);
  const res = await orm.delete(notificationChannels).where(eq(notificationChannels.id, id));
  return (res.meta.changes ?? 0) > 0;
}

export async function testNotificationChannel(
  d1: D1Database,
  id: string,
  appName = "Landing",
  requestUrl?: string,
): Promise<NotificationTestResult | null> {
  const orm = createDb(d1);
  const rows = await orm
    .select()
    .from(notificationChannels)
    .where(eq(notificationChannels.id, id))
    .limit(1);
  const channel = rows[0] ? toStoredChannel(rows[0]) : null;
  if (!channel) return null;

  const siteOrigin = await resolveSiteOrigin(d1, requestUrl);
  const now = Date.now();
  const result = await deliverToChannel(
    channel,
    {
      eventType: "test",
      eventName: "test",
      level: "ok",
      title: `${appName} Test Notification`,
      detail: `Channel "${channel.name}" is connected and ready to deliver telemetry alerts.`,
      targetType: "system",
      targetId: channel.id,
      targetLabel: channel.name,
      ts: now,
      serviceName: appName,
    },
    siteOrigin,
  );

  await orm
    .update(notificationChannels)
    .set({
      lastSentAt: now,
      lastError: result.ok ? "" : (result.error ?? "Delivery failed"),
    })
    .where(eq(notificationChannels.id, channel.id));

  console.log(
    JSON.stringify({
      message: "test notification dispatched",
      channelId: channel.id,
      type: channel.type,
      ok: result.ok,
      latencyMs: result.latencyMs,
    }),
  );

  return result;
}

async function dispatchNotifications(d1: D1Database, messages: DispatchMessage[]): Promise<number> {
  if (messages.length === 0) return 0;
  const orm = createDb(d1);
  const [rows, siteOrigin] = await Promise.all([
    orm.select().from(notificationChannels).where(eq(notificationChannels.enabled, 1)),
    resolveSiteOrigin(d1),
  ]);
  const channels = rows.map(toStoredChannel).filter((ch): ch is StoredChannel => ch !== null);
  if (channels.length === 0) return 0;

  let delivered = 0;
  const statusUpdates = new Map<string, { lastSentAt: number; lastError: string }>();

  await Promise.all(
    messages.flatMap((msg) =>
      channels
        .filter((ch) => msg.eventType === "test" || ch.events.includes(msg.eventType))
        .map(async (ch) => {
          const result = await deliverToChannel(ch, msg, siteOrigin);
          if (result.ok) delivered++;
          statusUpdates.set(ch.id, {
            lastSentAt: msg.ts,
            lastError: result.ok ? "" : (result.error ?? "Delivery failed"),
          });
          console.log(
            JSON.stringify({
              message: "notification dispatched",
              channelId: ch.id,
              type: ch.type,
              event: msg.eventName,
              ok: result.ok,
              latencyMs: result.latencyMs,
            }),
          );
        }),
    ),
  );

  if (statusUpdates.size > 0) {
    await Promise.all(
      Array.from(statusUpdates.entries()).map(([id, patch]) =>
        orm.update(notificationChannels).set(patch).where(eq(notificationChannels.id, id)),
      ),
    );
  }

  return delivered;
}

export interface AlertEvaluationInput {
  key: string;
  eventType: NotificationEventType;
  triggered: boolean;
  level: "warn" | "alert";
  cycleKey?: string;
  alertMessage: DispatchMessage;
  recoveryMessage?: DispatchMessage;
}

export async function evaluateAlertStates(
  d1: D1Database,
  items: AlertEvaluationInput[],
): Promise<DispatchMessage[]> {
  if (items.length === 0) return [];
  const orm = createDb(d1);

  const enabledRows = await orm
    .select({ cooldownMin: notificationChannels.cooldownMin })
    .from(notificationChannels)
    .where(eq(notificationChannels.enabled, 1));
  const minCooldownMs =
    enabledRows.length > 0
      ? Math.min(...enabledRows.map((r) => Math.max(1, r.cooldownMin))) * 60_000
      : 30 * 60_000;

  const keys = items.map((i) => i.key);
  const existingRows = await orm.select().from(alertStates).where(inArray(alertStates.key, keys));
  const stateMap = new Map(existingRows.map((r) => [r.key, r]));

  const toDispatch: DispatchMessage[] = [];
  const writes: Array<typeof alertStates.$inferInsert> = [];

  for (const item of items) {
    const prev = stateMap.get(item.key);
    const prevActive = prev?.active === 1;
    const prevCycle = prev?.cycleKey ?? "";
    const curCycle = item.cycleKey ?? "";
    const now = item.alertMessage.ts;

    if (item.triggered) {
      const cycleReset = Boolean(curCycle && prevCycle && curCycle !== prevCycle);
      const escalated = prevActive && prev?.lastLevel === "warn" && item.level === "alert";
      const cooldownElapsed =
        prevActive && now - (prev?.lastNotifiedAt ?? 0) >= minCooldownMs && !curCycle;

      if (!prevActive || cycleReset || escalated || cooldownElapsed) {
        toDispatch.push(item.alertMessage);
        writes.push({
          key: item.key,
          active: 1,
          lastNotifiedAt: now,
          lastLevel: item.level,
          cycleKey: curCycle,
        });
      }
    } else if (prevActive) {
      if (item.recoveryMessage) {
        toDispatch.push(item.recoveryMessage);
      }
      writes.push({
        key: item.key,
        active: 0,
        lastNotifiedAt: now,
        lastLevel: "ok",
        cycleKey: curCycle,
      });
    }
  }

  if (writes.length > 0) {
    await Promise.all(
      writes.map((row) =>
        orm
          .insert(alertStates)
          .values(row)
          .onConflictDoUpdate({
            target: alertStates.key,
            set: {
              active: row.active,
              lastNotifiedAt: row.lastNotifiedAt,
              lastLevel: row.lastLevel,
              cycleKey: row.cycleKey,
            },
          }),
      ),
    );
  }

  if (toDispatch.length > 0) {
    await dispatchNotifications(d1, toDispatch);
  }

  return toDispatch;
}

export async function checkStaleNodesAndNotify(
  d1: D1Database,
  appName = "Landing",
): Promise<number> {
  const orm = createDb(d1);
  const allNodes = await orm.select().from(nodes);
  if (allNodes.length === 0) return 0;

  const now = Date.now();
  const evals: AlertEvaluationInput[] = allNodes
    .filter((n) => n.lastSeenAt > 0)
    .map((n) => {
      const staleMs = now - n.lastSeenAt;
      const offline = staleMs > VPS_OFFLINE_THRESHOLD_MS;
      const staleMin = Math.max(2, Math.round(staleMs / 60_000));
      return {
        key: `vps_offline:${n.id}`,
        eventType: "vps_offline",
        triggered: offline,
        level: "alert",
        alertMessage: {
          eventType: "vps_offline",
          eventName: "vps.offline",
          level: "alert",
          title: `VPS ${n.name} is offline`,
          detail: `No heartbeat received for ${staleMin} min (${n.location || n.iata})`,
          targetType: "vps",
          targetId: n.id,
          targetLabel: `${n.iata} · ${n.name}`,
          ts: now,
          serviceName: appName,
        },
        recoveryMessage: {
          eventType: "vps_offline",
          eventName: "vps.online",
          level: "ok",
          title: `VPS ${n.name} is back online`,
          detail: `Telemetry heartbeat resumed (${n.location || n.iata})`,
          targetType: "vps",
          targetId: n.id,
          targetLabel: `${n.iata} · ${n.name}`,
          ts: now,
          serviceName: appName,
        },
      };
    });

  const sent = await evaluateAlertStates(d1, evals);
  const offlineAlerts = sent.filter((m) => m.eventName === "vps.offline");
  if (offlineAlerts.length > 0) {
    await orm.insert(signals).values(
      offlineAlerts.map((m) => ({
        id: crypto.randomUUID(),
        ts: m.ts,
        level: m.level,
        title: m.title,
        detail: m.detail,
        targetType: "vps" as const,
        targetId: m.targetId,
        targetLabel: m.targetLabel,
      })),
    );
    await pruneSignals(d1);
  }
  return sent.length;
}

function formatTrafficBytes(bytes: number): string {
  const tb = bytes / BYTES_PER_TB;
  if (tb >= 0.1) return `${tb.toFixed(2)} TB`;
  const gb = bytes / BYTES_PER_GB;
  return `${gb.toFixed(1)} GB`;
}

export async function evaluateNodeIngestAlerts(
  d1: D1Database,
  nodeId: string,
  appName = "Landing",
): Promise<void> {
  const orm = createDb(d1);
  const rows = await orm.select().from(nodes).where(eq(nodes.id, nodeId)).limit(1);
  const node = rows[0];
  if (!node) return;

  const now = Date.now();
  const billedBytes =
    node.billingMode === "out"
      ? node.txUsedBytes
      : node.billingMode === "in"
        ? node.rxUsedBytes
        : node.rxUsedBytes + node.txUsedBytes;
  const limitBytes = Math.max(1, node.quotaLimitGb * BYTES_PER_GB);
  const pct = (billedBytes / limitBytes) * 100;
  const quotaTriggered = pct >= node.alertThreshold;
  const quotaLevel: "warn" | "alert" = pct >= 100 ? "alert" : "warn";
  const modeLabel = node.billingMode === "out" ? "TX" : node.billingMode === "in" ? "RX" : "RX+TX";

  const sent = await evaluateAlertStates(d1, [
    {
      key: `vps_offline:${node.id}`,
      eventType: "vps_offline",
      triggered: false,
      level: "alert",
      alertMessage: {
        eventType: "vps_offline",
        eventName: "vps.offline",
        level: "alert",
        title: `VPS ${node.name} is offline`,
        detail: node.location || node.iata,
        targetType: "vps",
        targetId: node.id,
        targetLabel: `${node.iata} · ${node.name}`,
        ts: now,
        serviceName: appName,
      },
      recoveryMessage: {
        eventType: "vps_offline",
        eventName: "vps.online",
        level: "ok",
        title: `VPS ${node.name} is back online`,
        detail: `Agent heartbeat resumed (${node.location || node.iata})`,
        targetType: "vps",
        targetId: node.id,
        targetLabel: `${node.iata} · ${node.name}`,
        ts: now,
        serviceName: appName,
      },
    },
    {
      key: `vps_quota:${node.id}`,
      eventType: "vps_quota",
      triggered: quotaTriggered,
      level: quotaLevel,
      cycleKey:
        node.cycleKey || `${new Date(now).getUTCFullYear()}-${new Date(now).getUTCMonth() + 1}`,
      alertMessage: {
        eventType: "vps_quota",
        eventName: "vps.quota",
        level: quotaLevel,
        title: `VPS ${node.name} traffic quota reached ${pct.toFixed(1)}%`,
        detail: `${modeLabel} billed ${formatTrafficBytes(billedBytes)} / ${(node.quotaLimitGb / 1024).toFixed(2)} TB (threshold ${node.alertThreshold}%)`,
        targetType: "vps",
        targetId: node.id,
        targetLabel: `${node.iata} · ${node.name}`,
        ts: now,
        serviceName: appName,
      },
    },
  ]);

  if (sent.length > 0) {
    await orm.insert(signals).values(
      sent.map((m) => ({
        id: crypto.randomUUID(),
        ts: m.ts,
        level: m.level,
        title: m.title,
        detail: m.detail,
        targetType: "vps" as const,
        targetId: m.targetId,
        targetLabel: m.targetLabel,
      })),
    );
    await pruneSignals(d1);
  }
}
