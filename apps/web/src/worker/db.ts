import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import type {
  AgentIngestPayload,
  CadenceSlot,
  ContainerStatus,
  QuotaUpdateRequest,
  SignalEvent,
  TelemetrySnapshot,
  VpsNode,
  WebService,
} from "../shared/types";
import { alertStates, nodes, signals, webServices } from "./schema";
import { buildDemoSnapshot } from "./seed";

const BYTES_PER_TB = 1024 ** 4;
const ONLINE_STALE_MS = 90_000;
const WARN_LATENCY_MS = 500;
const MAX_NODE_HISTORY = 36;
const MAX_SERVICE_CHECKS = 48;
const MAX_SIGNALS = 60;

interface StoredNodeSample {
  ts: number;
  cpu: number;
  ram: number;
  rx: number;
  tx: number;
}

export interface StoredCheckSample {
  ts: number;
  region: string;
  ok: boolean;
  code: number;
  ms: number;
  dns: number;
  tcp: number;
  tls: number;
  ttfb: number;
  transfer: number;
}

const SCHEMA_DDL = [
  `CREATE TABLE IF NOT EXISTS nodes (
    id TEXT PRIMARY KEY,
    iata TEXT NOT NULL DEFAULT 'VPS',
    name TEXT NOT NULL,
    summary TEXT NOT NULL DEFAULT '',
    region_group TEXT NOT NULL DEFAULT 'apac',
    location TEXT NOT NULL DEFAULT '',
    ip TEXT NOT NULL DEFAULT '',
    os TEXT NOT NULL DEFAULT '',
    kernel TEXT NOT NULL DEFAULT '',
    spec TEXT NOT NULL DEFAULT '',
    arch TEXT NOT NULL DEFAULT '',
    uptime_sec INTEGER NOT NULL DEFAULT 0,
    cpu_pct REAL NOT NULL DEFAULT 0,
    ram_pct REAL NOT NULL DEFAULT 0,
    disk_pct REAL NOT NULL DEFAULT 0,
    load_1 REAL NOT NULL DEFAULT 0,
    load_5 REAL NOT NULL DEFAULT 0,
    load_15 REAL NOT NULL DEFAULT 0,
    rx_mbps REAL NOT NULL DEFAULT 0,
    tx_mbps REAL NOT NULL DEFAULT 0,
    billing_mode TEXT NOT NULL DEFAULT 'both' CHECK (billing_mode IN ('both', 'out', 'in')),
    rx_used_bytes INTEGER NOT NULL DEFAULT 0,
    tx_used_bytes INTEGER NOT NULL DEFAULT 0,
    quota_limit_gb REAL NOT NULL DEFAULT 2048,
    alert_threshold INTEGER NOT NULL DEFAULT 85,
    reset_day INTEGER NOT NULL DEFAULT 1,
    cycle_key TEXT NOT NULL DEFAULT '',
    containers_json TEXT NOT NULL DEFAULT '[]',
    history_json TEXT NOT NULL DEFAULT '[]',
    last_seen_at INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS web_services (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    url TEXT NOT NULL,
    proto TEXT NOT NULL DEFAULT 'HTTPS',
    category TEXT NOT NULL DEFAULT 'api',
    expected_status INTEGER NOT NULL DEFAULT 200,
    tls_days INTEGER NOT NULL DEFAULT 90,
    tls_issuer TEXT NOT NULL DEFAULT 'Cloudflare / ACME',
    tls_cipher TEXT NOT NULL DEFAULT 'TLS 1.3',
    tls_expire TEXT NOT NULL DEFAULT '',
    checks_json TEXT NOT NULL DEFAULT '[]',
    enabled INTEGER NOT NULL DEFAULT 1
  )`,
  `CREATE TABLE IF NOT EXISTS signals (
    id TEXT PRIMARY KEY,
    ts INTEGER NOT NULL,
    level TEXT NOT NULL DEFAULT 'ok' CHECK (level IN ('ok', 'warn', 'alert')),
    title TEXT NOT NULL,
    detail TEXT NOT NULL DEFAULT '',
    target_type TEXT NOT NULL DEFAULT 'vps' CHECK (target_type IN ('vps', 'web')),
    target_id TEXT NOT NULL,
    target_label TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_signals_ts ON signals (ts DESC)`,
  `CREATE TABLE IF NOT EXISTS notification_channels (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1,
    config_json TEXT NOT NULL DEFAULT '{}',
    events_json TEXT NOT NULL DEFAULT '[]',
    cooldown_min INTEGER NOT NULL DEFAULT 30,
    last_sent_at INTEGER NOT NULL DEFAULT 0,
    last_error TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS alert_states (
    key TEXT PRIMARY KEY,
    active INTEGER NOT NULL DEFAULT 0,
    last_notified_at INTEGER NOT NULL DEFAULT 0,
    last_level TEXT NOT NULL DEFAULT 'ok' CHECK (last_level IN ('ok', 'warn', 'alert')),
    cycle_key TEXT NOT NULL DEFAULT ''
  )`,
];

let schemaReadyInIsolate = false;

export function createDb(d1: D1Database) {
  return drizzle(d1);
}

export async function ensureSchema(d1: D1Database): Promise<void> {
  if (schemaReadyInIsolate) return;
  await d1.batch(SCHEMA_DDL.map((stmt) => d1.prepare(stmt)));
  schemaReadyInIsolate = true;
}

function parseJsonArray<T>(raw: string): T[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function formatUptime(sec: number): string {
  const days = Math.floor(sec / 86400);
  const hours = Math.floor((sec % 86400) / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  if (days > 0) return `${days}d ${String(hours).padStart(2, "0")}h`;
  return `${hours}h ${String(mins).padStart(2, "0")}m`;
}

function cycleProgress(resetDay: number, now: Date): { daysElapsed: number; daysTotal: number } {
  const day = now.getUTCDate();
  const daysTotal = 30;
  const clampedReset = Math.max(1, Math.min(28, resetDay));
  const diff = day >= clampedReset ? day - clampedReset + 1 : daysTotal - clampedReset + day;
  return { daysElapsed: Math.max(1, Math.min(daysTotal, diff)), daysTotal };
}

function formatSignalTime(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export async function appendServiceChecks(
  d1: D1Database,
  entries: Array<{ serviceId: string; sample: StoredCheckSample }>,
): Promise<void> {
  if (entries.length === 0) return;
  const orm = createDb(d1);
  const ids = [...new Set(entries.map((e) => e.serviceId))];
  const existing = await orm
    .select({ id: webServices.id, checksJson: webServices.checksJson })
    .from(webServices)
    .where(inArray(webServices.id, ids));

  const map = new Map(existing.map((r) => [r.id, parseJsonArray<StoredCheckSample>(r.checksJson)]));
  for (const { serviceId, sample } of entries) {
    const list = map.get(serviceId);
    if (!list) continue;
    list.push(sample);
    if (list.length > MAX_SERVICE_CHECKS) {
      list.splice(0, list.length - MAX_SERVICE_CHECKS);
    }
  }

  await Promise.all(
    Array.from(map.entries()).map(([id, list]) =>
      orm
        .update(webServices)
        .set({ checksJson: JSON.stringify(list) })
        .where(eq(webServices.id, id)),
    ),
  );
}

export async function pruneSignals(d1: D1Database): Promise<void> {
  const orm = createDb(d1);
  const recent = await orm
    .select({ id: signals.id })
    .from(signals)
    .orderBy(desc(signals.ts))
    .limit(MAX_SIGNALS);
  if (recent.length < MAX_SIGNALS) return;
  const keepIds = new Set(recent.map((r) => r.id));
  const all = await orm.select({ id: signals.id }).from(signals);
  const dropIds = all.map((r) => r.id).filter((id) => !keepIds.has(id));
  if (dropIds.length > 0) {
    await orm.delete(signals).where(inArray(signals.id, dropIds));
  }
}

export async function upsertWebService(
  d1: D1Database,
  service: {
    id: string;
    name: string;
    url: string;
    proto: "HTTPS" | "HTTP" | "WSS" | "TCP";
    category: "api" | "site";
    expectedStatus: number;
  },
): Promise<void> {
  const orm = createDb(d1);
  await orm
    .insert(webServices)
    .values({ ...service, enabled: 1 })
    .onConflictDoUpdate({
      target: webServices.id,
      set: {
        name: sql`excluded.name`,
        url: sql`excluded.url`,
        proto: sql`excluded.proto`,
        category: sql`excluded.category`,
        expectedStatus: sql`excluded.expected_status`,
        enabled: 1,
      },
    });
}

export async function deleteWebService(d1: D1Database, serviceId: string): Promise<boolean> {
  const orm = createDb(d1);
  const [res] = await Promise.all([
    orm.delete(webServices).where(eq(webServices.id, serviceId)),
    orm.delete(signals).where(and(eq(signals.targetType, "web"), eq(signals.targetId, serviceId))),
    orm
      .delete(alertStates)
      .where(inArray(alertStates.key, [`web_down:${serviceId}`, `web_slow:${serviceId}`])),
  ]);
  return (res.meta.changes ?? 0) > 0;
}

export async function deleteVpsNode(d1: D1Database, nodeId: string): Promise<boolean> {
  const orm = createDb(d1);
  const [res] = await Promise.all([
    orm.delete(nodes).where(eq(nodes.id, nodeId)),
    orm.delete(signals).where(and(eq(signals.targetType, "vps"), eq(signals.targetId, nodeId))),
    orm
      .delete(alertStates)
      .where(inArray(alertStates.key, [`vps_offline:${nodeId}`, `vps_quota:${nodeId}`])),
  ]);
  return (res.meta.changes ?? 0) > 0;
}

export async function clearSignals(d1: D1Database): Promise<number> {
  const orm = createDb(d1);
  const res = await orm.delete(signals);
  return res.meta.changes ?? 0;
}

export async function ingestAgentPayload(
  d1: D1Database,
  payload: AgentIngestPayload,
): Promise<{ nodeId: string; receivedAt: number }> {
  const orm = createDb(d1);
  const now = Date.now();
  const containersJson = JSON.stringify(payload.containers ?? []);

  const prev = await orm
    .select({ historyJson: nodes.historyJson })
    .from(nodes)
    .where(eq(nodes.id, payload.id))
    .limit(1);
  const history = prev[0] ? parseJsonArray<StoredNodeSample>(prev[0].historyJson) : [];
  history.push({
    ts: now,
    cpu: Number(payload.cpu_pct.toFixed(1)),
    ram: Number(payload.ram_pct.toFixed(1)),
    rx: Number(payload.rx_mbps.toFixed(1)),
    tx: Number(payload.tx_mbps.toFixed(1)),
  });
  if (history.length > MAX_NODE_HISTORY) {
    history.splice(0, history.length - MAX_NODE_HISTORY);
  }
  const historyJson = JSON.stringify(history);

  await orm
    .insert(nodes)
    .values({
      id: payload.id,
      iata: payload.iata ?? payload.id.slice(0, 3).toUpperCase(),
      name: payload.name,
      summary: payload.summary ?? payload.spec,
      regionGroup: payload.region_group ?? "apac",
      location: payload.location ?? "Custom Region",
      ip: payload.ip ?? "",
      os: payload.os,
      kernel: payload.kernel,
      spec: payload.spec,
      arch: payload.arch,
      uptimeSec: Math.max(0, Math.round(payload.uptime_sec)),
      cpuPct: payload.cpu_pct,
      ramPct: payload.ram_pct,
      diskPct: payload.disk_pct,
      load1: payload.load[0],
      load5: payload.load[1],
      load15: payload.load[2],
      rxMbps: payload.rx_mbps,
      txMbps: payload.tx_mbps,
      billingMode: payload.billing_mode ?? "both",
      rxUsedBytes: Math.max(0, Math.round(payload.rx_used_bytes)),
      txUsedBytes: Math.max(0, Math.round(payload.tx_used_bytes)),
      quotaLimitGb: payload.quota_limit_gb ?? 2048,
      alertThreshold: payload.alert_threshold ?? 85,
      resetDay: payload.reset_day ?? 1,
      cycleKey: payload.cycle_key ?? "",
      containersJson,
      historyJson,
      lastSeenAt: now,
    })
    .onConflictDoUpdate({
      target: nodes.id,
      set: {
        name: sql`excluded.name`,
        summary: sql`COALESCE(NULLIF(excluded.summary, ''), ${nodes.summary})`,
        os: sql`excluded.os`,
        kernel: sql`excluded.kernel`,
        spec: sql`excluded.spec`,
        arch: sql`excluded.arch`,
        ip: sql`COALESCE(NULLIF(excluded.ip, ''), ${nodes.ip})`,
        uptimeSec: sql`excluded.uptime_sec`,
        cpuPct: sql`excluded.cpu_pct`,
        ramPct: sql`excluded.ram_pct`,
        diskPct: sql`excluded.disk_pct`,
        load1: sql`excluded.load_1`,
        load5: sql`excluded.load_5`,
        load15: sql`excluded.load_15`,
        rxMbps: sql`excluded.rx_mbps`,
        txMbps: sql`excluded.tx_mbps`,
        rxUsedBytes: sql`excluded.rx_used_bytes`,
        txUsedBytes: sql`excluded.tx_used_bytes`,
        cycleKey: sql`excluded.cycle_key`,
        containersJson: sql`excluded.containers_json`,
        historyJson: sql`excluded.history_json`,
        lastSeenAt: sql`excluded.last_seen_at`,
      },
    });

  if (payload.probes && payload.probes.length > 0) {
    await appendServiceChecks(
      d1,
      payload.probes.map((probe) => ({
        serviceId: probe.service_id,
        sample: {
          ts: now,
          region: probe.region,
          ok: probe.ok,
          code: probe.status_code,
          ms: probe.latency_ms,
          dns: 0,
          tcp: 0,
          tls: 0,
          ttfb: probe.latency_ms,
          transfer: 0,
        },
      })),
    );
  }

  return { nodeId: payload.id, receivedAt: now };
}

export async function updateNodeQuota(
  d1: D1Database,
  nodeId: string,
  patch: QuotaUpdateRequest,
): Promise<boolean> {
  const orm = createDb(d1);
  const updates: Partial<typeof nodes.$inferInsert> = {};

  if (patch.billingMode) updates.billingMode = patch.billingMode;
  if (patch.quotaLimitTB !== undefined) updates.quotaLimitGb = patch.quotaLimitTB * 1024;
  if (patch.alertThreshold !== undefined) updates.alertThreshold = Math.round(patch.alertThreshold);
  if (patch.resetDay !== undefined) updates.resetDay = Math.round(patch.resetDay);

  if (Object.keys(updates).length === 0) return false;

  const res = await orm.update(nodes).set(updates).where(eq(nodes.id, nodeId));
  return (res.meta.changes ?? 0) > 0;
}

export async function getTelemetrySnapshot(
  d1: D1Database,
  allowDemoFallback: boolean,
): Promise<TelemetrySnapshot> {
  const orm = createDb(d1);
  const now = Date.now();
  const nowDate = new Date(now);

  try {
    await ensureSchema(d1);
    const [nodeRows, serviceRows, signalRows] = await Promise.all([
      orm.select().from(nodes).orderBy(asc(nodes.id)),
      orm
        .select()
        .from(webServices)
        .where(eq(webServices.enabled, 1))
        .orderBy(asc(webServices.name)),
      orm.select().from(signals).orderBy(desc(signals.ts)).limit(30),
    ]);

    if (nodeRows.length === 0 && serviceRows.length === 0 && allowDemoFallback) {
      return buildDemoSnapshot(now);
    }

    const vpsNodes: VpsNode[] = nodeRows.map((row) => {
      const samples = parseJsonArray<StoredNodeSample>(row.historyJson);
      const { daysElapsed, daysTotal } = cycleProgress(row.resetDay, nowDate);
      const containers = parseJsonArray<ContainerStatus>(row.containersJson);

      return {
        id: row.id,
        iata: row.iata,
        name: row.name,
        summary: row.summary || row.spec,
        regionGroup: row.regionGroup === "euus" ? "euus" : "apac",
        location: row.location,
        ip: row.ip,
        os: row.os,
        kernel: row.kernel,
        spec: row.spec,
        arch: row.arch,
        uptime: formatUptime(row.uptimeSec),
        online: now - row.lastSeenAt <= ONLINE_STALE_MS,
        cpu: Number(row.cpuPct.toFixed(1)),
        ram: Number(row.ramPct.toFixed(1)),
        disk: Number(row.diskPct.toFixed(1)),
        load: [row.load1, row.load5, row.load15],
        rx: Number(row.rxMbps.toFixed(1)),
        tx: Number(row.txMbps.toFixed(1)),
        billingMode: row.billingMode,
        rxUsedTB: Number((row.rxUsedBytes / BYTES_PER_TB).toFixed(6)),
        txUsedTB: Number((row.txUsedBytes / BYTES_PER_TB).toFixed(6)),
        quotaLimitTB: Number((row.quotaLimitGb / 1024).toFixed(2)),
        alertThreshold: row.alertThreshold,
        resetDay: row.resetDay,
        daysElapsed,
        daysTotal,
        cpuHist: samples.length > 1 ? samples.map((x) => x.cpu) : [row.cpuPct, row.cpuPct],
        ramHist: samples.length > 1 ? samples.map((x) => x.ram) : [row.ramPct, row.ramPct],
        rxHist: samples.length > 1 ? samples.map((x) => x.rx) : [row.rxMbps, row.rxMbps],
        txHist: samples.length > 1 ? samples.map((x) => x.tx) : [row.txMbps, row.txMbps],
        containers,
        lastSeenAt: row.lastSeenAt,
      };
    });

    const services: WebService[] = serviceRows.map((row) => {
      const checks = parseJsonArray<StoredCheckSample>(row.checksJson);
      const latest = checks[checks.length - 1];
      const okCount = checks.filter((c) => c.ok).length;
      const uptime = checks.length > 0 ? Number(((okCount / checks.length) * 100).toFixed(2)) : 100;
      const latency = latest?.ms ?? 0;
      const status: WebService["status"] =
        latest && !latest.ok ? "down" : latency > WARN_LATENCY_MS ? "warn" : "ok";

      const cadence: CadenceSlot[] = checks.map((c) => ({
        state: !c.ok ? "down" : c.ms > WARN_LATENCY_MS ? "warn" : "ok",
        latency: c.ms,
        avail: c.ok ? 100 : 0,
        heightPct: !c.ok ? 100 : Math.max(58, Math.min(96, 56 + Math.round(c.ms / 10))),
      }));

      const latestByRegion = new Map<string, StoredCheckSample>();
      for (const c of checks) latestByRegion.set(c.region, c);

      return {
        id: row.id,
        name: row.name,
        url: row.url,
        shortUrl: row.url.replace(/^[a-z]+:\/\//i, ""),
        proto:
          row.proto === "HTTP"
            ? "HTTP"
            : row.proto === "WSS"
              ? "WSS"
              : row.proto === "TCP"
                ? "TCP"
                : "HTTPS",
        category: row.category === "site" ? "site" : "api",
        status,
        httpCode: latest ? `${latest.code}` : "PENDING",
        uptime,
        latency,
        tlsDays: row.tlsDays,
        tlsIssuer: row.tlsIssuer,
        tlsCipher: row.tlsCipher,
        tlsExpire: row.tlsExpire,
        waterfall: {
          dns: latest?.dns ?? 0,
          tcp: latest?.tcp ?? 0,
          tls: latest?.tls ?? 0,
          ttfb: latest?.ttfb ?? latency,
          transfer: latest?.transfer ?? 0,
        },
        probes: Array.from(latestByRegion.values()).map((c) => ({
          region: c.region,
          code: String(c.code),
          ms: c.ms,
        })),
        cadence,
        p50Hist: checks.length > 1 ? checks.map((c) => c.ms) : [latency, latency],
        p95Hist: checks.length > 1 ? checks.map((c) => Math.round(c.ms * 1.4)) : [latency, latency],
      };
    });

    const activeNodeIds = new Set(vpsNodes.map((n) => n.id));
    const activeServiceIds = new Set(services.map((s) => s.id));
    const signalEvents: SignalEvent[] = signalRows
      .filter((s) =>
        s.targetType === "web" ? activeServiceIds.has(s.targetId) : activeNodeIds.has(s.targetId),
      )
      .map((s) => ({
        id: s.id,
        time: formatSignalTime(s.ts),
        ts: s.ts,
        level: s.level,
        title: s.title,
        detail: s.detail,
        targetType: s.targetType,
        targetId: s.targetId,
        targetLabel: s.targetLabel,
      }));

    const avgCpu =
      vpsNodes.length > 0 ? vpsNodes.reduce((sum, n) => sum + n.cpu, 0) / vpsNodes.length : 0;
    const avgLat =
      services.length > 0 ? services.reduce((sum, s) => sum + s.latency, 0) / services.length : 0;

    const horizonLen = 36;
    const horizonCpu = Array.from({ length: horizonLen }, (_, idx) => {
      let sum = 0;
      let count = 0;
      for (const n of vpsNodes) {
        const hist = n.cpuHist;
        if (hist.length === 0) continue;
        const offset = hist.length - horizonLen + idx;
        const sample = offset >= 0 ? hist[offset] : hist[0];
        if (sample !== undefined) {
          sum += sample;
          count++;
        }
      }
      return Number(Math.max(0, count > 0 ? sum / count : avgCpu).toFixed(1));
    });

    const horizonLat = Array.from({ length: horizonLen }, (_, idx) => {
      let sum = 0;
      let count = 0;
      for (const s of services) {
        const hist = s.p50Hist;
        if (hist.length === 0) continue;
        const offset = hist.length - horizonLen + idx;
        const sample = offset >= 0 ? hist[offset] : hist[0];
        if (sample !== undefined) {
          sum += sample;
          count++;
        }
      }
      return Number(Math.max(0, count > 0 ? sum / count : avgLat).toFixed(1));
    });

    return {
      source: "d1",
      generatedAt: now,
      horizonCpu,
      horizonLat,
      nodes: vpsNodes,
      services,
      signals: signalEvents,
    };
  } catch (err) {
    console.error(
      JSON.stringify({
        message: "D1 query failed, checking demo fallback",
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    if (allowDemoFallback) return buildDemoSnapshot(now);
    throw err;
  }
}
