import type {
  AgentIngestPayload,
  BillingMode,
  ContainerStatus,
  CreateNotificationChannelRequest,
  CreateServiceRequest,
  NotificationChannelOptions,
  NotificationChannelType,
  NotificationEventType,
  QuotaUpdateRequest,
  UpdateNotificationChannelRequest,
} from "./schemas";

export type {
  AgentIngestPayload,
  BillingMode,
  ContainerStatus,
  CreateNotificationChannelRequest,
  CreateServiceRequest,
  NotificationChannelOptions,
  NotificationChannelType,
  NotificationEventType,
  QuotaUpdateRequest,
  UpdateNotificationChannelRequest,
};

export type TimeRange = "1H" | "24H" | "7D" | "30D";
export type NavView = "overview" | "vps" | "quota" | "web" | "signals";
type SignalLevel = "ok" | "warn" | "alert";

export interface VpsNode {
  id: string;
  iata: string;
  name: string;
  summary: string;
  regionGroup: "apac" | "euus";
  location: string;
  ip: string;
  os: string;
  kernel: string;
  spec: string;
  arch: string;
  uptime: string;
  online: boolean;
  cpu: number;
  ram: number;
  disk: number;
  load: [number, number, number];
  /** Real-time network speed in MB/s */
  rx: number;
  tx: number;
  /** Traffic quota billing configuration & cycle usage (TB) */
  billingMode: BillingMode;
  rxUsedTB: number;
  txUsedTB: number;
  quotaLimitTB: number;
  alertThreshold: number;
  resetDay: number;
  daysElapsed: number;
  daysTotal: number;
  cpuHist: number[];
  ramHist: number[];
  rxHist: number[];
  txHist: number[];
  containers: ContainerStatus[];
  lastSeenAt: number;
}

export interface CadenceSlot {
  state: "ok" | "warn" | "down";
  latency: number;
  avail: number;
  heightPct: number;
}

interface ProbePoint {
  region: string;
  code: string;
  ms: number;
}

interface RequestWaterfall {
  dns: number;
  tcp: number;
  tls: number;
  ttfb: number;
  transfer: number;
}

export interface WebService {
  id: string;
  name: string;
  url: string;
  shortUrl: string;
  proto: "HTTPS" | "HTTP" | "WSS" | "TCP";
  category: "api" | "site";
  status: "ok" | "warn" | "down";
  httpCode: string;
  uptime: number;
  latency: number;
  tlsDays: number;
  tlsIssuer: string;
  tlsCipher: string;
  tlsExpire: string;
  waterfall: RequestWaterfall;
  probes: ProbePoint[];
  cadence: CadenceSlot[];
  p50Hist: number[];
  p95Hist: number[];
}

export interface SignalEvent {
  id: string;
  time: string;
  ts: number;
  level: SignalLevel;
  title: string;
  detail: string;
  targetType: "vps" | "web";
  targetId: string;
  targetLabel: string;
}

export interface TelemetrySnapshot {
  source: "d1" | "demo";
  generatedAt: number;
  horizonCpu: number[];
  horizonLat: number[];
  nodes: VpsNode[];
  services: WebService[];
  signals: SignalEvent[];
}

export const ALL_NOTIFICATION_PLATFORMS = [
  "bark",
  "telegram",
  "discord",
  "feishu",
  "dingtalk",
  "wecombot",
  "serverchan",
  "pushplus",
  "ntfy",
] as const;

export const ALL_NOTIFICATION_EVENTS = [
  "web_down",
  "web_slow",
  "vps_offline",
  "vps_quota",
] as const;

export interface NotificationChannelView {
  id: string;
  name: string;
  type: NotificationChannelType;
  enabled: boolean;
  targetPreview: string;
  events: NotificationEventType[];
  cooldownMin: number;
  lastSentAt: number;
  lastError: string;
  createdAt: number;
}

export interface NotificationTestResult {
  ok: boolean;
  latencyMs: number;
  error?: string;
}
