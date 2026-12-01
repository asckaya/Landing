import { LiquidGlass } from "@sohumsuthar/liquid-glass";
import { Lock, Unlock, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { verifyAdminToken } from "../api";
import { SPRING_GENTLE } from "./MotionPrimitives";

interface AdminModalProps {
  open: boolean;
  isAdmin: boolean;
  theme: "light" | "dark";
  onClose: () => void;
  onUnlock: (token: string) => void;
  onLock: () => void;
}

export function AdminModal({ open, isAdmin, theme, onClose, onUnlock, onLock }: AdminModalProps) {
  const { t } = useTranslation();
  const [tokenInput, setTokenInput] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifying(true);
    setError(false);
    try {
      const ok = await verifyAdminToken(tokenInput);
      if (ok) {
        onUnlock(tokenInput.trim());
        setTokenInput("");
        onClose();
      } else {
        setError(true);
      }
    } catch {
      setError(true);
    } finally {
      setVerifying(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            aria-hidden="true"
            className="fixed inset-0 backdrop-blur-[6px]"
            style={{
              backgroundColor: theme === "dark" ? "rgba(0, 0, 0, 0.58)" : "rgba(14, 19, 24, 0.30)",
            }}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            initial={{ opacity: 0, scale: 0.94, y: 10 }}
            animate={
              error
                ? { opacity: 1, scale: 1, y: 0, x: [0, -7, 7, -4, 4, 0] }
                : { opacity: 1, scale: 1, y: 0, x: 0 }
            }
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={error ? { duration: 0.36 } : SPRING_GENTLE}
            className="relative z-10 w-full max-w-[400px]"
          >
            <LiquidGlass
              lens
              variant="regular"
              lensOptions={{ bezel: 16, refraction: 0.9, dispersion: 5, radius: 28 }}
              style={{ "--lg-radius": "28px" } as React.CSSProperties}
              contentClassName="p-5 sm:p-6"
            >
              <div className="mb-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-[15.5px] font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
                  {isAdmin ? (
                    <Unlock size={16} className="text-[var(--jade)]" />
                  ) : (
                    <Lock size={16} className="text-[var(--cobalt)]" />
                  )}
                  <span>{t("admin.title")}</span>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label={t("admin.closeBtn")}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[var(--bg-recessed)] text-[var(--ink-secondary)] transition-colors hover:text-[var(--ink-primary)]"
                >
                  <X size={15} />
                </button>
              </div>

              <p className="mb-4 text-[12.5px] leading-[1.6] text-[var(--ink-secondary)]">
                {t(isAdmin ? "admin.descUnlocked" : "admin.descLocked")}
              </p>

              {isAdmin ? (
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="h-9 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 text-[12.5px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  >
                    {t("admin.closeBtn")}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onLock();
                      onClose();
                    }}
                    className="h-9 rounded-full border border-[var(--amber-border)] bg-[var(--amber-soft)] px-4 text-[12.5px] font-medium text-[var(--amber)]"
                  >
                    {t("admin.lockBtn")}
                  </button>
                </div>
              ) : (
                <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-3">
                  <input
                    type="password"
                    value={tokenInput}
                    onChange={(e) => {
                      setTokenInput(e.target.value);
                      setError(false);
                    }}
                    placeholder={t("admin.tokenPlaceholder")}
                    className="h-10 w-full rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-surface-hover)] px-3.5 text-[13px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--cobalt)] focus:outline-none"
                  />
                  {error && (
                    <div className="text-[12px] text-[var(--carmine)]">
                      {t("admin.invalidToken")}
                    </div>
                  )}
                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={onClose}
                      className="h-9 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 text-[12.5px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                    >
                      {t("admin.closeBtn")}
                    </button>
                    <button
                      type="submit"
                      disabled={verifying}
                      className="h-9 rounded-full bg-[var(--cobalt)] px-5 text-[12.5px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60"
                    >
                      {t(verifying ? "admin.verifyingBtn" : "admin.unlockBtn")}
                    </button>
                  </div>
                </form>
              )}
            </LiquidGlass>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
