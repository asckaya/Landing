import NumberFlow from "@number-flow/react";
import { motion, useMotionTemplate, useMotionValue } from "motion/react";
import type { MouseEvent, ReactNode } from "react";
import { cn } from "../utils/cn";

export const SPRING_SNAPPY = {
  type: "spring" as const,
  stiffness: 520,
  damping: 36,
  mass: 0.7,
};

export const SPRING_GENTLE = {
  type: "spring" as const,
  stiffness: 320,
  damping: 30,
};

interface SpotlightCardProps {
  children: ReactNode;
  className?: string;
  onClick?: () => void;
  interactive?: boolean;
}

export function SpotlightCard({
  children,
  className,
  onClick,
  interactive = false,
}: SpotlightCardProps) {
  const mouseX = useMotionValue(-300);
  const mouseY = useMotionValue(-300);

  const handleMouseMove = (e: MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    mouseX.set(e.clientX - rect.left);
    mouseY.set(e.clientY - rect.top);
  };

  const handleMouseLeave = () => {
    mouseX.set(-300);
    mouseY.set(-300);
  };

  const spotlightBg = useMotionTemplate`radial-gradient(280px circle at ${mouseX}px ${mouseY}px, var(--spotlight-glow), transparent 72%)`;

  if (interactive) {
    return (
      <motion.button
        type="button"
        onClick={onClick}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        whileHover={{ y: -3 }}
        whileTap={{ scale: 0.992 }}
        transition={SPRING_SNAPPY}
        className={cn(
          "surface-card-interactive group relative overflow-hidden text-left",
          className,
        )}
      >
        <motion.span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
          style={{ background: spotlightBg }}
        />
        <div className="relative z-10 flex h-full w-full flex-col gap-3.5">{children}</div>
      </motion.button>
    );
  }

  return (
    <motion.section
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={cn("surface-card group relative overflow-hidden", className)}
    >
      <motion.span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-100"
        style={{ background: spotlightBg }}
      />
      <div className="relative z-10">{children}</div>
    </motion.section>
  );
}

export function AnimatedTraffic({ tb, className }: { tb: number; className?: string }) {
  const safe = Math.max(0, tb);
  let value = 0;
  let unit = "MB";
  let digits = 0;

  if (safe >= 0.1) {
    value = Number(safe.toFixed(2));
    unit = "TB";
    digits = 2;
  } else {
    const gb = safe * 1024;
    if (gb >= 1) {
      value = Number(gb.toFixed(1));
      unit = "GB";
      digits = 1;
    } else {
      const mb = gb * 1024;
      value = mb >= 1 ? Math.round(mb) : 0;
      unit = "MB";
      digits = 0;
    }
  }

  return (
    <span className={cn("inline-flex items-baseline gap-[0.26em]", className)}>
      <NumberFlow
        value={value}
        format={{ minimumFractionDigits: digits, maximumFractionDigits: digits }}
      />
      <span>{unit}</span>
    </span>
  );
}
