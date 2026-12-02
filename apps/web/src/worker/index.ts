import { zValidator } from "@hono/zod-validator";
import type { MiddlewareHandler } from "hono";
import { Hono } from "hono";
import {
  AgentIngestSchema,
  CreateNotificationChannelSchema,
  CreateServiceSchema,
  inferServiceProto,
  QuotaUpdateSchema,
  UpdateNotificationChannelSchema,
} from "../shared/schemas";
import { extractBearerToken, verifySecretToken } from "./auth";
import {
  clearSignals,
  deleteVpsNode,
  deleteWebService,
  ensureSchema,
  getTelemetrySnapshot,
  ingestAgentPayload,
  updateNodeQuota,
  upsertWebService,
} from "./db";
import type { WorkerEnv } from "./env";
import {
  checkStaleNodesAndNotify,
  createNotificationChannel,
  deleteNotificationChannel,
  evaluateNodeIngestAlerts,
  listNotificationChannels,
  rememberSiteOrigin,
  testNotificationChannel,
  updateNotificationChannel,
} from "./notifier";
import { runEdgeProbes } from "./prober";

type AppEnv = { Bindings: WorkerEnv };

function requireSecret(secretKey: "AGENT_TOKEN" | "ADMIN_TOKEN"): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const expected = c.env[secretKey];
    if (expected) {
      const provided = extractBearerToken(c.req.raw);
      const valid = await verifySecretToken(provided, expected);
      if (!valid) {
        return c.json({ error: `Unauthorized (${secretKey})` }, 401);
      }
    }
    await next();
  };
}

const app = new Hono<AppEnv>();

app.onError((err, c) => {
  console.error(
    JSON.stringify({
      message: "unhandled worker error",
      path: c.req.path,
      method: c.req.method,
      error: err.message,
    }),
  );
  return c.json({ error: "Internal server error" }, 500);
});

app.get("/api/health", (c) =>
  c.json({
    ok: true,
    service: c.env.APP_NAME ?? "Landing",
    timestamp: Date.now(),
  }),
);

app.get("/api/admin/verify", requireSecret("ADMIN_TOKEN"), (c) =>
  c.json({ ok: true, protected: Boolean(c.env.ADMIN_TOKEN) }),
);

app.get("/api/telemetry", async (c) => {
  const allowDemo = String(c.env.DEMO_FALLBACK ?? "true").toLowerCase() !== "false";
  const snapshot = await getTelemetrySnapshot(c.env.DB, allowDemo);
  return c.json(snapshot, 200, { "Cache-Control": "no-store" });
});

app.post(
  "/api/agent/ingest",
  requireSecret("AGENT_TOKEN"),
  zValidator("json", AgentIngestSchema),
  async (c) => {
    const payload = c.req.valid("json");
    await ensureSchema(c.env.DB);
    const result = await ingestAgentPayload(c.env.DB, payload);
    const alertTask = rememberSiteOrigin(c.env.DB, c.req.url)
      .then(() => evaluateNodeIngestAlerts(c.env.DB, result.nodeId, c.env.APP_NAME ?? "Landing"))
      .catch((err) => {
        console.error(
          JSON.stringify({
            message: "node ingest alert evaluation failed",
            nodeId: result.nodeId,
            error: err instanceof Error ? err.message : String(err),
          }),
        );
      });
    try {
      c.executionCtx.waitUntil(alertTask);
    } catch {
      await alertTask;
    }
    console.log(
      JSON.stringify({
        message: "agent telemetry ingested",
        nodeId: result.nodeId,
        cpu: payload.cpu_pct,
        rxBytes: payload.rx_used_bytes,
        txBytes: payload.tx_used_bytes,
      }),
    );
    return c.json({ ok: true, ...result }, 202);
  },
);

app.patch(
  "/api/nodes/:id/quota",
  requireSecret("ADMIN_TOKEN"),
  zValidator("json", QuotaUpdateSchema),
  async (c) => {
    const patch = c.req.valid("json");
    await ensureSchema(c.env.DB);
    const nodeId = c.req.param("id");
    const updated = await updateNodeQuota(c.env.DB, nodeId, patch);
    return c.json({ ok: true, updated, nodeId });
  },
);

app.delete("/api/nodes/:id", requireSecret("ADMIN_TOKEN"), async (c) => {
  await ensureSchema(c.env.DB);
  const id = c.req.param("id");
  const deleted = await deleteVpsNode(c.env.DB, id);
  return c.json({ ok: true, deleted, id });
});

app.post(
  "/api/services",
  requireSecret("ADMIN_TOKEN"),
  zValidator("json", CreateServiceSchema),
  async (c) => {
    const body = c.req.valid("json");
    await ensureSchema(c.env.DB);
    const id = body.id ?? `svc-${crypto.randomUUID().slice(0, 8)}`;
    await upsertWebService(c.env.DB, {
      id,
      name: body.name,
      url: body.url,
      proto: inferServiceProto(body.url, body.proto),
      category: body.category,
      expectedStatus: body.expectedStatus,
    });
    await runEdgeProbes(c.env.DB, c.env.APP_NAME ?? "Landing").catch(() => {});
    return c.json({ ok: true, id }, 201);
  },
);

app.delete("/api/services/:id", requireSecret("ADMIN_TOKEN"), async (c) => {
  await ensureSchema(c.env.DB);
  const id = c.req.param("id");
  const deleted = await deleteWebService(c.env.DB, id);
  return c.json({ ok: true, deleted, id });
});

app.post("/api/services/probe", requireSecret("ADMIN_TOKEN"), async (c) => {
  await ensureSchema(c.env.DB);
  await rememberSiteOrigin(c.env.DB, c.req.url);
  const outcomes = await runEdgeProbes(c.env.DB, c.env.APP_NAME ?? "Landing");
  return c.json({ ok: true, probed: outcomes.length, outcomes });
});

app.delete("/api/signals", requireSecret("ADMIN_TOKEN"), async (c) => {
  await ensureSchema(c.env.DB);
  const cleared = await clearSignals(c.env.DB);
  return c.json({ ok: true, cleared });
});

app.get("/api/notifications", requireSecret("ADMIN_TOKEN"), async (c) => {
  await ensureSchema(c.env.DB);
  await rememberSiteOrigin(c.env.DB, c.req.url);
  const channels = await listNotificationChannels(c.env.DB);
  return c.json({ channels }, 200, { "Cache-Control": "no-store" });
});

app.post(
  "/api/notifications",
  requireSecret("ADMIN_TOKEN"),
  zValidator("json", CreateNotificationChannelSchema),
  async (c) => {
    const body = c.req.valid("json");
    await ensureSchema(c.env.DB);
    await rememberSiteOrigin(c.env.DB, c.req.url);
    const channel = await createNotificationChannel(c.env.DB, body);
    return c.json({ ok: true, channel }, 201);
  },
);

app.patch(
  "/api/notifications/:id",
  requireSecret("ADMIN_TOKEN"),
  zValidator("json", UpdateNotificationChannelSchema),
  async (c) => {
    const patch = c.req.valid("json");
    await ensureSchema(c.env.DB);
    const id = c.req.param("id");
    const updated = await updateNotificationChannel(c.env.DB, id, patch);
    return c.json({ ok: true, updated, id });
  },
);

app.delete("/api/notifications/:id", requireSecret("ADMIN_TOKEN"), async (c) => {
  await ensureSchema(c.env.DB);
  const id = c.req.param("id");
  const deleted = await deleteNotificationChannel(c.env.DB, id);
  return c.json({ ok: true, deleted, id });
});

app.post("/api/notifications/:id/test", requireSecret("ADMIN_TOKEN"), async (c) => {
  await ensureSchema(c.env.DB);
  const id = c.req.param("id");
  const result = await testNotificationChannel(
    c.env.DB,
    id,
    c.env.APP_NAME ?? "Landing",
    c.req.url,
  );
  if (!result) {
    return c.json({ error: "Notification channel not found" }, 404);
  }
  return c.json(result, result.ok ? 200 : 502);
});

export default {
  fetch(request: Request, env: WorkerEnv, ctx: ExecutionContext): Response | Promise<Response> {
    return app.fetch(request, env, ctx);
  },

  scheduled(_controller: ScheduledController, env: WorkerEnv, ctx: ExecutionContext): void {
    const appName = env.APP_NAME ?? "Landing";
    ctx.waitUntil(
      ensureSchema(env.DB)
        .then(async () => {
          const [outcomes, staleAlerts] = await Promise.all([
            runEdgeProbes(env.DB, appName),
            checkStaleNodesAndNotify(env.DB, appName),
          ]);
          console.log(
            JSON.stringify({
              message: "scheduled edge probe cycle complete",
              probed: outcomes.length,
              staleAlerts,
            }),
          );
        })
        .catch((err) => {
          console.error(
            JSON.stringify({
              message: "scheduled edge probe cycle failed",
              error: err instanceof Error ? err.message : String(err),
            }),
          );
        }),
    );
  },
} satisfies ExportedHandler<WorkerEnv>;
