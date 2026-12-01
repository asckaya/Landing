import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { BillingMode, VpsNode } from "../../shared/types";
import { BILLING_MODE_STYLE, type ComputedQuota } from "../utils/quota";

export function ModePill({ mode }: { mode: BillingMode }) {
  const { t } = useTranslation();
  const style = BILLING_MODE_STYLE[mode];
  const Icon = mode === "both" ? ArrowUpDown : mode === "out" ? ArrowUp : ArrowDown;
  return (
    <span
      className="inline-flex h-[20px] items-center gap-1 whitespace-nowrap rounded-full px-2 text-[10.5px] font-medium tracking-[0.01em]"
      style={{ backgroundColor: style.bgVar, color: style.fgVar }}
    >
      <Icon size={10} strokeWidth={2.2} className="shrink-0" />
      <span>{t(`billing.${mode}.label`)}</span>
    </span>
  );
}

export function QuotaBar({
  node,
  quota,
  size = "sm",
}: {
  node: VpsNode;
  quota: ComputedQuota;
  size?: "sm" | "lg";
}) {
  const { t } = useTranslation();
  const overrideColor =
    quota.severity === "crit"
      ? "var(--carmine)"
      : quota.severity === "warn"
        ? "var(--amber)"
        : null;

  return (
    <div
      className={`relative flex w-full gap-[1.5px] overflow-hidden rounded-full bg-[var(--bg-recessed)] ${
        size === "lg" ? "h-2" : "h-[5px]"
      }`}
    >
      {node.billingMode === "both" ? (
        <>
          <div
            className="h-full transition-[width,background-color] duration-500 ease-out"
            style={{
              width: `${quota.rxSegPct.toFixed(1)}%`,
              backgroundColor: overrideColor ?? "var(--cobalt)",
            }}
            title={t("quota.barRxTitle", { tb: node.rxUsedTB.toFixed(2) })}
          />
          <div
            className="h-full transition-[width,background-color] duration-500 ease-out"
            style={{
              width: `${quota.txSegPct.toFixed(1)}%`,
              backgroundColor: overrideColor ?? "var(--violet)",
            }}
            title={t("quota.barTxTitle", { tb: node.txUsedTB.toFixed(2) })}
          />
        </>
      ) : node.billingMode === "out" ? (
        <div
          className="h-full transition-[width,background-color] duration-500 ease-out"
          style={{
            width: `${quota.txSegPct.toFixed(1)}%`,
            backgroundColor: overrideColor ?? "var(--violet)",
          }}
          title={t("quota.barTxTitle", { tb: node.txUsedTB.toFixed(2) })}
        />
      ) : (
        <div
          className="h-full transition-[width,background-color] duration-500 ease-out"
          style={{
            width: `${quota.rxSegPct.toFixed(1)}%`,
            backgroundColor: overrideColor ?? "var(--jade)",
          }}
          title={t("quota.barRxTitle", { tb: node.rxUsedTB.toFixed(2) })}
        />
      )}

      <span
        className="pointer-events-none absolute -top-px -bottom-px w-[1.5px] bg-[var(--ink-primary)] opacity-35"
        style={{ left: `${node.alertThreshold}%` }}
        title={t("quota.barThresholdTitle", { pct: node.alertThreshold })}
      />
    </div>
  );
}
