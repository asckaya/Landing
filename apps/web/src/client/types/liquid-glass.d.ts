declare module "@sohumsuthar/liquid-glass" {
  import type { CSSProperties, HTMLAttributes, ReactNode } from "react";

  export interface LiquidLensOptions {
    bezel?: number;
    refraction?: number;
    dispersion?: number;
    radius?: number;
    maxTexture?: number;
  }

  export interface LiquidGlassProps extends HTMLAttributes<HTMLDivElement> {
    macro?: boolean;
    variant?: "clear" | "regular";
    dimmed?: boolean;
    interactive?: boolean;
    lens?: boolean;
    lensOptions?: LiquidLensOptions;
    mobileFlat?: boolean;
    contentClassName?: string;
    contentStyle?: CSSProperties;
    children?: ReactNode;
  }

  export interface LiquidGlassEffectsOptions {
    cursor?: boolean;
    spotlight?: boolean;
    reveal?: boolean;
    scroll?: boolean;
    routeKey?: string;
  }

  export function LiquidGlass(props: LiquidGlassProps): ReactNode;
  export function LiquidGlassFilter(): ReactNode;
}

declare module "@sohumsuthar/liquid-glass/hooks/useLiquidGlassEffects" {
  import type { LiquidGlassEffectsOptions } from "@sohumsuthar/liquid-glass";

  export function useLiquidGlassEffects(opts?: LiquidGlassEffectsOptions): void;
}
