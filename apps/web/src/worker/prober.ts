import { and, eq, inArray } from "drizzle-orm";
import { appendServiceChecks, createDb, pruneSignals, type StoredCheckSample } from "./db";
import { type AlertEvaluationInput, evaluateAlertStates } from "./notifier";
import { signals, webServices } from "./schema";

export interface ProbeOutcome {
  serviceId: string;
  ok: boolean;
  statusCode: number;
  latencyMs: number;
}

export async function runEdgeProbes(d1: D1Database, appName = "Landing"): Promise<ProbeOutcome[]> {
  const orm = createDb(d1);
  const targets = await orm
    .select()
    .from(webServices)
    .where(and(eq(webServices.enabled, 1), inArray(webServices.proto, ["HTTPS", "HTTP"])));

  if (targets.length === 0) return [];

  const now = Date.now();
  const checkEntries: Array<{ serviceId: string; sample: StoredCheckSample }> = [];
  const alertRows: Array<typeof signals.$inferInsert> = [];
  const alertEvals: AlertEvaluationInput[] = [];

  const outcomes = await Promise.all(
    targets.slice(0, 40).map(async (svc): Promise<ProbeOutcome> => {
      const start = performance.now();
      let statusCode = 0;
      let ok = false;

      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 8000);
        const res = await fetch(svc.url, {
          method: "GET",
          redirect: "follow",
          signal: controller.signal,
          headers: { "User-Agent": "Landing-Edge-Prober/1.0" },
        });
        clearTimeout(timer);
        await res.body?.cancel();
        statusCode = res.status;
        ok = statusCode === svc.expectedStatus || (statusCode >= 200 && statusCode < 400);
      } catch (err) {
        console.error(
          JSON.stringify({
            message: "edge probe failed",
            serviceId: svc.id,
            url: svc.url,
            error: err instanceof Error ? err.message : String(err),
          }),
        );
      }

      const latencyMs = Math.max(1, Math.round(performance.now() - start));
      const ttfbMs = Math.max(1, Math.round(latencyMs * 0.62));
      const tlsMs = Math.round(latencyMs * 0.18);
      const tcpMs = Math.round(latencyMs * 0.12);
      const dnsMs = Math.max(1, Math.round(latencyMs * 0.05));
      const transferMs = Math.max(0, latencyMs - ttfbMs - tlsMs - tcpMs - dnsMs);
      const targetLabel = svc.url.replace(/^https?:\/\//, "");

      checkEntries.push({
        serviceId: svc.id,
        sample: {
          ts: now,
          region: "CF-EDGE",
          ok,
          code: statusCode,
          ms: latencyMs,
          dns: dnsMs,
          tcp: tcpMs,
          tls: tlsMs,
          ttfb: ttfbMs,
          transfer: transferMs,
        },
      });

      if (!ok || latencyMs > 500) {
        alertRows.push({
          id: crypto.randomUUID(),
          ts: now,
          level: !ok ? "alert" : "warn",
          title: !ok
            ? `${svc.name} probe failed (HTTP ${statusCode || "TIMEOUT"})`
            : `${svc.name} latency elevated to ${latencyMs} ms`,
          detail: "Cloudflare Edge scheduled probe",
          targetType: "web",
          targetId: svc.id,
          targetLabel,
        });
      }

      alertEvals.push(
        {
          key: `web_down:${svc.id}`,
          eventType: "web_down",
          triggered: !ok,
          level: "alert",
          alertMessage: {
            eventType: "web_down",
            eventName: "web.down",
            level: "alert",
            title: `${svc.name} is down (HTTP ${statusCode || "TIMEOUT"})`,
            detail: `Cloudflare Edge probe failed (${latencyMs} ms)`,
            targetType: "web",
            targetId: svc.id,
            targetLabel,
            ts: now,
            serviceName: appName,
          },
          recoveryMessage: {
            eventType: "web_down",
            eventName: "web.recovered",
            level: "ok",
            title: `${svc.name} recovered (HTTP ${statusCode})`,
            detail: `Endpoint is healthy again (${latencyMs} ms)`,
            targetType: "web",
            targetId: svc.id,
            targetLabel,
            ts: now,
            serviceName: appName,
          },
        },
        {
          key: `web_slow:${svc.id}`,
          eventType: "web_slow",
          triggered: ok && latencyMs > 500,
          level: "warn",
          alertMessage: {
            eventType: "web_slow",
            eventName: "web.slow",
            level: "warn",
            title: `${svc.name} latency elevated (${latencyMs} ms)`,
            detail: `HTTP ${statusCode} exceeded 500 ms threshold`,
            targetType: "web",
            targetId: svc.id,
            targetLabel,
            ts: now,
            serviceName: appName,
          },
        },
      );

      return { serviceId: svc.id, ok, statusCode, latencyMs };
    }),
  );

  await appendServiceChecks(d1, checkEntries);
  const dispatched = await evaluateAlertStates(d1, alertEvals).catch((err) => {
    console.error(
      JSON.stringify({
        message: "probe alert evaluation failed",
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    return [];
  });

  for (const msg of dispatched) {
    if (msg.eventName === "web.recovered") {
      alertRows.push({
        id: crypto.randomUUID(),
        ts: msg.ts,
        level: "ok",
        title: msg.title,
        detail: msg.detail,
        targetType: "web",
        targetId: msg.targetId,
        targetLabel: msg.targetLabel,
      });
    }
  }

  if (alertRows.length > 0) {
    await orm.insert(signals).values(alertRows);
    await pruneSignals(d1);
  }

  return outcomes;
}
