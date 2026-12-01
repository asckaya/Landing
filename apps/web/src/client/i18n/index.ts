import i18n from "i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import { initReactI18next } from "react-i18next";
import type { TelemetrySnapshot } from "../../shared/types";
import { en, zh } from "./resources";

declare module "i18next" {
  interface CustomTypeOptions {
    defaultNS: "translation";
    resources: {
      translation: typeof zh;
    };
  }
}

void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      zh: { translation: zh },
      en: { translation: en },
    },
    fallbackLng: "en",
    supportedLngs: ["zh", "en"],
    nonExplicitSupportedLngs: true,
    load: "languageOnly",
    detection: {
      order: ["querystring", "localStorage", "navigator"],
      lookupQuerystring: "lang",
      lookupLocalStorage: "landing-locale",
      caches: ["localStorage"],
    },
    interpolation: {
      escapeValue: false,
    },
  });

const DEMO_EN_NODES: Record<string, { summary: string; location: string }> = {
  "nrt-01": { summary: "4C 8G · Ubuntu 24.04 · Core Cluster", location: "Japan · Tokyo" },
  "sin-02": { summary: "4C 8G · Debian 12 · APAC Relay", location: "Singapore · Jurong" },
  "fra-01": { summary: "4C 16G · Ubuntu 24.04 · EU Compliance", location: "Germany · Frankfurt" },
  "sjc-03": { summary: "6C 16G · Debian 12 · Primary DB", location: "USA · San Jose" },
  "hkg-01": { summary: "2C 4G · Alpine 3.20 · BGP Gateway", location: "Hong Kong · Kwai Chung" },
  "kix-02": { summary: "2C 4G · Debian 12 · Standby & Probe", location: "Japan · Osaka" },
};

const DEMO_EN_SERVICES: Record<string, string> = {
  "svc-api": "Core API Gateway",
  "svc-app": "Main Control Panel",
  "svc-cdn": "Edge Static CDN",
  "svc-auth": "Identity & OIDC Auth",
  "svc-hooks": "Webhook Event Relay",
  "svc-ws": "Realtime Push Gateway",
  "svc-docs": "Documentation Portal",
  "svc-pg": "PostgreSQL Read Proxy",
};

const DEMO_EN_REGIONS: Record<string, string> = {
  "东京 · NRT": "Tokyo · NRT",
  "新加坡 · SIN": "Singapore · SIN",
  "法兰克福 · FRA": "Frankfurt · FRA",
  "硅谷 · SJC": "Silicon Valley · SJC",
};

const DEMO_EN_SIGNALS: Record<string, { time: string; title: string; detail: string }> = {
  "sig-1": {
    time: "Today 15:48:06",
    title: "Singapore Edge 02 outbound quota reached 86.0% (1.72 / 2.00 TB)",
    detail:
      "Projected end-of-cycle usage is 107.5% at current pace; consider rebalancing egress routes",
  },
  "sig-2": {
    time: "Today 14:32:18",
    title: "Webhook Event Relay latency elevated to 284 ms",
    detail: "Singapore probe detected higher TTFB, and TLS certificate expires in 14 days",
  },
  "sig-3": {
    time: "Today 13:10:04",
    title: "Silicon Valley DB 03 inbound-only quota steady at 58.0%",
    detail: "Outbound backup replication is exempt from billing; PostgreSQL buffers within 78%",
  },
  "sig-4": {
    time: "Today 11:05:41",
    title: "Frankfurt EU 01 completed unattended kernel security check",
    detail: "No pending reboot patches; bidirectional cycle usage at 24.5%",
  },
  "sig-5": {
    time: "Yesterday 22:18:09",
    title: "Core API Gateway & Control Panel TLS certificates renewed",
    detail: "ACME DNS-01 verified via Let's Encrypt E6, valid until 2027-02-12",
  },
  "sig-6": {
    time: "11-28 09:12:30",
    title: "Osaka Standby 02 cold replica sync verified",
    detail: "WAL replay lag < 120 ms; Rust landing-agent footprint 3.8 MB",
  },
};

export function localizeDemoSnapshot(
  snapshot: TelemetrySnapshot,
  language: string,
): TelemetrySnapshot {
  if (language.startsWith("zh") || snapshot.source !== "demo") return snapshot;
  return {
    ...snapshot,
    nodes: snapshot.nodes.map((n) => {
      const tr = DEMO_EN_NODES[n.id];
      return tr ? { ...n, summary: tr.summary, location: tr.location } : n;
    }),
    services: snapshot.services.map((s) => ({
      ...s,
      name: DEMO_EN_SERVICES[s.id] ?? s.name,
      probes: s.probes.map((p) => ({
        ...p,
        region: DEMO_EN_REGIONS[p.region] ?? p.region,
      })),
    })),
    signals: snapshot.signals.map((sig) => {
      const tr = DEMO_EN_SIGNALS[sig.id];
      return tr ? { ...sig, time: tr.time, title: tr.title, detail: tr.detail } : sig;
    }),
  };
}
