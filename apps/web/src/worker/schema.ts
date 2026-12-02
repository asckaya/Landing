import { index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";
import type { BillingMode, NotificationChannelType } from "../shared/types";

export const nodes = sqliteTable("nodes", {
  id: text("id").primaryKey(),
  iata: text("iata").notNull().default("VPS"),
  name: text("name").notNull(),
  summary: text("summary").notNull().default(""),
  regionGroup: text("region_group").notNull().default("apac"),
  location: text("location").notNull().default(""),
  ip: text("ip").notNull().default(""),
  os: text("os").notNull().default(""),
  kernel: text("kernel").notNull().default(""),
  spec: text("spec").notNull().default(""),
  arch: text("arch").notNull().default(""),
  uptimeSec: integer("uptime_sec").notNull().default(0),
  cpuPct: real("cpu_pct").notNull().default(0),
  ramPct: real("ram_pct").notNull().default(0),
  diskPct: real("disk_pct").notNull().default(0),
  load1: real("load_1").notNull().default(0),
  load5: real("load_5").notNull().default(0),
  load15: real("load_15").notNull().default(0),
  rxMbps: real("rx_mbps").notNull().default(0),
  txMbps: real("tx_mbps").notNull().default(0),
  billingMode: text("billing_mode").$type<BillingMode>().notNull().default("both"),
  rxUsedBytes: integer("rx_used_bytes").notNull().default(0),
  txUsedBytes: integer("tx_used_bytes").notNull().default(0),
  quotaLimitGb: real("quota_limit_gb").notNull().default(2048),
  alertThreshold: integer("alert_threshold").notNull().default(85),
  resetDay: integer("reset_day").notNull().default(1),
  cycleKey: text("cycle_key").notNull().default(""),
  containersJson: text("containers_json").notNull().default("[]"),
  historyJson: text("history_json").notNull().default("[]"),
  lastSeenAt: integer("last_seen_at").notNull().default(0),
});

export const webServices = sqliteTable("web_services", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  url: text("url").notNull(),
  proto: text("proto").notNull().default("HTTPS"),
  category: text("category").notNull().default("api"),
  expectedStatus: integer("expected_status").notNull().default(200),
  tlsDays: integer("tls_days").notNull().default(90),
  tlsIssuer: text("tls_issuer").notNull().default("Cloudflare / ACME"),
  tlsCipher: text("tls_cipher").notNull().default("TLS 1.3"),
  tlsExpire: text("tls_expire").notNull().default(""),
  checksJson: text("checks_json").notNull().default("[]"),
  enabled: integer("enabled").notNull().default(1),
});

export const signals = sqliteTable(
  "signals",
  {
    id: text("id").primaryKey(),
    ts: integer("ts").notNull(),
    level: text("level").$type<"ok" | "warn" | "alert">().notNull().default("ok"),
    title: text("title").notNull(),
    detail: text("detail").notNull().default(""),
    targetType: text("target_type").$type<"vps" | "web">().notNull().default("vps"),
    targetId: text("target_id").notNull(),
    targetLabel: text("target_label").notNull(),
  },
  (t) => [index("idx_signals_ts").on(t.ts)],
);

export const notificationChannels = sqliteTable("notification_channels", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  type: text("type").$type<NotificationChannelType>().notNull(),
  enabled: integer("enabled").notNull().default(1),
  configJson: text("config_json").notNull().default("{}"),
  eventsJson: text("events_json").notNull().default("[]"),
  cooldownMin: integer("cooldown_min").notNull().default(30),
  lastSentAt: integer("last_sent_at").notNull().default(0),
  lastError: text("last_error").notNull().default(""),
  createdAt: integer("created_at").notNull(),
});

export const alertStates = sqliteTable("alert_states", {
  key: text("key").primaryKey(),
  active: integer("active").notNull().default(0),
  lastNotifiedAt: integer("last_notified_at").notNull().default(0),
  lastLevel: text("last_level").$type<"ok" | "warn" | "alert">().notNull().default("ok"),
  cycleKey: text("cycle_key").notNull().default(""),
});
