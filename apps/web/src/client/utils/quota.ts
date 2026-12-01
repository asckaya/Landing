import type { BillingMode, TimeRange, VpsNode } from "../../shared/types";

export const BILLING_MODE_STYLE: Record<
  BillingMode,
  {
    bgVar: string;
    fgVar: string;
  }
> = {
  both: {
    bgVar: "var(--cobalt-soft)",
    fgVar: "var(--cobalt)",
  },
  out: {
    bgVar: "var(--violet-soft)",
    fgVar: "var(--violet)",
  },
  in: {
    bgVar: "var(--jade-soft)",
    fgVar: "var(--jade)",
  },
};

export const RANGE_META: Record<
  TimeRange,
  {
    cadenceStepMin: number;
    uptimeOffset: number;
    startLabel: string;
    midLabel: string;
  }
> = {
  "1H": {
    cadenceStepMin: 1.25,
    uptimeOffset: 0,
    startLabel: "-60m",
    midLabel: "-30m",
  },
  "24H": {
    cadenceStepMin: 30,
    uptimeOffset: 0,
    startLabel: "-24h",
    midLabel: "-12h",
  },
  "7D": {
    cadenceStepMin: 210,
    uptimeOffset: -0.01,
    startLabel: "-7d",
    midLabel: "-3.5d",
  },
  "30D": {
    cadenceStepMin: 900,
    uptimeOffset: -0.02,
    startLabel: "-30d",
    midLabel: "-15d",
  },
};

export interface ComputedQuota {
  counted: number;
  pct: number;
  projectedTB: number;
  projectedPct: number;
  daysLeft: number;
  severity: "ok" | "warn" | "crit";
  rxSegPct: number;
  txSegPct: number;
}

export function computeNodeQuota(node: VpsNode): ComputedQuota {
  let counted = 0;
  if (node.billingMode === "both") counted = node.rxUsedTB + node.txUsedTB;
  else if (node.billingMode === "out") counted = node.txUsedTB;
  else counted = node.rxUsedTB;

  const limit = Math.max(0.01, node.quotaLimitTB);
  const pct = (counted / limit) * 100;
  const projectedTB = (counted / Math.max(1, node.daysElapsed)) * node.daysTotal;
  const projectedPct = (projectedTB / limit) * 100;
  const daysLeft = Math.max(1, node.daysTotal - node.daysElapsed);

  let severity: ComputedQuota["severity"] = "ok";
  if (pct >= 95) severity = "crit";
  else if (pct >= node.alertThreshold || projectedPct >= 100) severity = "warn";

  let rxSegPct = 0;
  let txSegPct = 0;
  if (node.billingMode === "both") {
    const total = Math.max(0.0001, counted);
    const cappedPct = Math.min(100, pct);
    rxSegPct = (node.rxUsedTB / total) * cappedPct;
    txSegPct = (node.txUsedTB / total) * cappedPct;
  } else if (node.billingMode === "out") {
    txSegPct = Math.min(100, pct);
  } else {
    rxSegPct = Math.min(100, pct);
  }

  return {
    counted,
    pct,
    projectedTB,
    projectedPct,
    daysLeft,
    severity,
    rxSegPct,
    txSegPct,
  };
}

export function meterColor(val: number, fallback: string): string {
  if (val >= 88) return "var(--carmine)";
  if (val >= 74) return "var(--amber)";
  return fallback;
}

export function computeSparkPoints(values: number[]): string {
  const w = 72;
  const h = 20;
  const pad = 2;
  const slice = values.slice(-20);
  if (slice.length < 2) return `2,10 70,10`;
  const min = Math.min(...slice) * 0.85;
  const max = Math.max(...slice) * 1.08 + 1;
  return slice
    .map((v, i, arr) => {
      const x = pad + (i / (arr.length - 1)) * (w - pad * 2);
      const y = h - pad - ((v - min) / (max - min)) * (h - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}
