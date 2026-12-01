import { z } from "zod";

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

export type BillingMode = z.infer<typeof BillingModeSchema>;
export type ContainerStatus = z.infer<typeof ContainerStatusSchema>;
export type AgentIngestPayload = z.infer<typeof AgentIngestSchema>;
export type QuotaUpdateRequest = z.infer<typeof QuotaUpdateSchema>;
export type CreateServiceRequest = z.input<typeof CreateServiceSchema>;
