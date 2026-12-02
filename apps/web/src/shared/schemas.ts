import { z } from "zod";
import { ALL_NOTIFICATION_EVENTS, ALL_NOTIFICATION_PLATFORMS } from "./types";

const BillingModeSchema = z.enum(["both", "out", "in"]);
const RegionGroupSchema = z.enum(["apac", "euus"]);

const ContainerStatusSchema = z.object({
  name: z.string().min(1).max(128),
  status: z.enum(["healthy", "warn", "down"]),
  cpu: z.string().max(32),
  mem: z.string().max(32),
});

const AgentProbeReportSchema = z.object({
  service_id: z.string().min(1).max(64),
  region: z.string().min(1).max(64),
  ok: z.boolean(),
  status_code: z.number().int().min(0).max(599),
  latency_ms: z.number().int().min(0).max(60_000),
});

export const AgentIngestSchema = z.object({
  id: z.string().min(1).max(64),
  iata: z.string().min(2).max(6).optional(),
  name: z.string().min(1).max(128),
  summary: z.string().max(256).optional(),
  region_group: RegionGroupSchema.optional(),
  location: z.string().max(128).optional(),
  ip: z.string().max(64).optional(),
  os: z.string().max(128),
  kernel: z.string().max(128),
  spec: z.string().max(128),
  arch: z.string().max(64),
  uptime_sec: z.number().nonnegative(),
  cpu_pct: z.number().min(0).max(100),
  ram_pct: z.number().min(0).max(100),
  disk_pct: z.number().min(0).max(100),
  load: z.tuple([z.number().nonnegative(), z.number().nonnegative(), z.number().nonnegative()]),
  rx_mbps: z.number().nonnegative(),
  tx_mbps: z.number().nonnegative(),
  billing_mode: BillingModeSchema.optional(),
  rx_used_bytes: z.number().nonnegative(),
  tx_used_bytes: z.number().nonnegative(),
  quota_limit_gb: z.number().positive().optional(),
  alert_threshold: z.number().int().min(50).max(99).optional(),
  reset_day: z.number().int().min(1).max(28).optional(),
  cycle_key: z.string().max(32).optional(),
  containers: z.array(ContainerStatusSchema).optional(),
  probes: z.array(AgentProbeReportSchema).optional(),
});

export const QuotaUpdateSchema = z
  .object({
    billingMode: BillingModeSchema.optional(),
    quotaLimitTB: z.number().positive().max(1000).optional(),
    alertThreshold: z.number().int().min(50).max(99).optional(),
    resetDay: z.number().int().min(1).max(28).optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: "At least one quota field must be provided",
  });

export const CreateServiceSchema = z.object({
  id: z.string().min(1).max(64).optional(),
  name: z.string().min(1).max(128),
  url: z
    .string()
    .min(1)
    .max(512)
    .refine(
      (val) => /^(https?|wss?|tcp):\/\//i.test(val),
      "URL must start with http://, https://, ws://, wss://, or tcp://",
    ),
  proto: z.enum(["HTTPS", "HTTP", "WSS", "TCP"]).optional(),
  category: z.enum(["api", "site"]).default("api"),
  expectedStatus: z.number().int().min(100).max(599).default(200),
});

export function inferServiceProto(
  url: string,
  explicit?: "HTTPS" | "HTTP" | "WSS" | "TCP",
): "HTTPS" | "HTTP" | "WSS" | "TCP" {
  if (explicit) return explicit;
  const lower = url.toLowerCase();
  if (lower.startsWith("http://")) return "HTTP";
  if (lower.startsWith("ws://") || lower.startsWith("wss://")) return "WSS";
  if (lower.startsWith("tcp://")) return "TCP";
  return "HTTPS";
}

const NotificationChannelTypeSchema = z.enum(ALL_NOTIFICATION_PLATFORMS);

const NotificationEventSchema = z.enum(ALL_NOTIFICATION_EVENTS);

function isSafeHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" && u.protocol !== "http:") return false;
    const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (
      !host ||
      host === "localhost" ||
      host.endsWith(".localhost") ||
      host.endsWith(".local") ||
      host === "::1" ||
      host === "0.0.0.0" ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      /^f[cd][0-9a-f]{2}:/i.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

const NotificationChannelOptionsSchema = z
  .object({
    bark: z
      .object({
        group: z.string().trim().max(64).optional(),
        sound: z.string().trim().max(64).optional(),
        icon: z
          .string()
          .trim()
          .max(512)
          .refine((v) => v === "" || isSafeHttpUrl(v), "Icon must be a valid public HTTP(S) URL")
          .optional(),
        url: z
          .string()
          .trim()
          .max(512)
          .refine((v) => v === "" || isSafeHttpUrl(v), "URL must be a valid public HTTP(S) URL")
          .optional(),
      })
      .optional(),
    ntfy: z
      .object({
        accessToken: z.string().trim().max(256).optional(),
      })
      .optional(),
  })
  .optional();

export const CreateNotificationChannelSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    type: NotificationChannelTypeSchema,
    token: z.string().trim().min(3).max(512),
    options: NotificationChannelOptionsSchema,
    enabled: z.boolean().default(true),
    events: z
      .array(NotificationEventSchema)
      .min(1)
      .max(4)
      .default([...ALL_NOTIFICATION_EVENTS]),
    cooldownMin: z.number().int().min(1).max(1440).default(30),
  })
  .superRefine((data, ctx) => {
    if (/^https?:\/\//i.test(data.token) && !isSafeHttpUrl(data.token)) {
      ctx.addIssue({
        code: "custom",
        path: ["token"],
        message: "URL must be a valid public http:// or https:// endpoint",
      });
    }
    if (data.type === "telegram") {
      const [botToken, chatId] = data.token.split("#");
      if (!botToken?.trim() || !chatId?.trim()) {
        ctx.addIssue({
          code: "custom",
          path: ["token"],
          message: "Telegram token must be formatted as BOT_TOKEN#CHAT_ID",
        });
      }
    }
  });

export const UpdateNotificationChannelSchema = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    enabled: z.boolean().optional(),
    events: z.array(NotificationEventSchema).min(1).max(4).optional(),
    cooldownMin: z.number().int().min(1).max(1440).optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: "At least one notification channel field must be provided",
  });

export type BillingMode = z.infer<typeof BillingModeSchema>;
export type ContainerStatus = z.infer<typeof ContainerStatusSchema>;
export type AgentIngestPayload = z.infer<typeof AgentIngestSchema>;
export type QuotaUpdateRequest = z.infer<typeof QuotaUpdateSchema>;
export type CreateServiceRequest = z.input<typeof CreateServiceSchema>;
export type NotificationChannelType = z.infer<typeof NotificationChannelTypeSchema>;
export type NotificationEventType = z.infer<typeof NotificationEventSchema>;
export type NotificationChannelOptions = z.infer<typeof NotificationChannelOptionsSchema>;
export type CreateNotificationChannelRequest = z.input<typeof CreateNotificationChannelSchema>;
export type UpdateNotificationChannelRequest = z.infer<typeof UpdateNotificationChannelSchema>;
