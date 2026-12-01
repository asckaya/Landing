import { useEffect, useRef, useState } from "react";

interface HiDPIChartProps {
  seriesA: number[];
  seriesB: number[];
  colorAVar: string;
  colorBVar: string;
  fillLight: string;
  fillDark: string;
  theme: "light" | "dark";
  height?: number;
  unit?: string;
  fixedMax?: number;
  dualScale?: boolean;
  unitA?: string;
  unitB?: string;
  startLabel?: string;
  midLabel?: string;
  nowLabel?: string;
  showAxes?: boolean;
  onHoverChange?: (index: number) => void;
}

function drawSmooth(ctx: CanvasRenderingContext2D, pts: Array<{ x: number; y: number }>) {
  if (pts.length < 2) return;
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 0; i < pts.length - 1; i++) {
    const xc = (pts[i].x + pts[i + 1].x) / 2;
    const yc = (pts[i].y + pts[i + 1].y) / 2;
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, xc, yc);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last.x, last.y);
}

export function HiDPIChart({
  seriesA,
  seriesB,
  colorAVar,
  colorBVar,
  fillLight,
  fillDark,
  theme,
  height = 148,
  unit = "",
  fixedMax,
  dualScale = false,
  unitA = "%",
  unitB = "ms",
  startLabel = "-60m",
  midLabel = "-30m",
  nowLabel = "Now",
  showAxes = true,
  onHoverChange,
}: HiDPIChartProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hoverIdx, setHoverIdx] = useState(-1);
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const updateSize = () => {
      const rect = canvas.getBoundingClientRect();
      setCanvasSize({ width: rect.width, height: rect.height });
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || canvasSize.width === 0 || canvasSize.height === 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(canvasSize.width * dpr);
    canvas.height = Math.round(canvasSize.height * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    const w = canvasSize.width;
    const h = canvasSize.height;
    const style = getComputedStyle(document.documentElement);
    const getVar = (v: string) => style.getPropertyValue(v).trim();

    const borderColor = getVar("--border-hairline");
    const inkMuted = getVar("--ink-muted");
    const fontMono = getVar("--font-mono");
    const colorA = getVar(colorAVar);
    const colorB = getVar(colorBVar);

    const padL = showAxes ? 36 : dualScale ? 38 : 12;
    const padR = showAxes ? 14 : dualScale ? 52 : 12;
    const padT = 14;
    const padB = showAxes ? 22 : 14;
    const usableW = Math.max(10, w - padL - padR);
    const usableH = Math.max(10, h - padT - padB);

    ctx.clearRect(0, 0, w, h);

    const allVals = seriesA.concat(seriesB);
    const maxA = dualScale
      ? Math.max(20, Math.min(100, Math.ceil((Math.max(...seriesA, 5) * 1.4) / 5) * 5))
      : (fixedMax ?? Math.max(10, Math.ceil(Math.max(...allVals, 1) * 1.18)));
    const maxB = dualScale
      ? Math.max(80, Math.ceil((Math.max(...seriesB, 20) * 1.35) / 20) * 20)
      : maxA;
    ctx.save();
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1;
    ctx.font = `10px ${fontMono}`;
    ctx.fillStyle = inkMuted;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    const steps = showAxes ? 3 : 2;
    for (let i = 0; i <= steps; i++) {
      const ratio = i / steps;
      const y = padT + usableH * ratio;
      ctx.beginPath();
      ctx.setLineDash(showAxes && i === steps ? [] : [2, 4]);
      ctx.moveTo(padL, y);
      ctx.lineTo(w - padR, y);
      ctx.stroke();
      if (showAxes) {
        const val = Math.round(maxA * (1 - ratio));
        ctx.fillText(`${val}${unit}`, padL - 6, y);
      } else if (dualScale && (i === 0 || i === steps)) {
        const valA = Math.round(maxA * (1 - ratio));
        const valB = Math.round(maxB * (1 - ratio));
        ctx.textAlign = "right";
        ctx.fillStyle = inkMuted;
        ctx.fillText(`${valA}${unitA}`, padL - 9, y);
        ctx.textAlign = "left";
        ctx.fillText(`${valB}${unitB}`, w - padR + 10, y);
      }
    }
    ctx.restore();

    const n = Math.max(2, seriesA.length);
    const toPts = (arr: number[], scaleMax: number) =>
      arr.map((v, i) => ({
        x: padL + (i / (n - 1)) * usableW,
        y: padT + usableH - (Math.min(scaleMax, Math.max(0, v)) / scaleMax) * usableH,
      }));

    const ptsA = toPts(seriesA, maxA);
    const ptsB = toPts(seriesB, maxB);
    ctx.save();
    ctx.beginPath();
    drawSmooth(ctx, ptsA);
    ctx.lineTo(ptsA[ptsA.length - 1].x, padT + usableH);
    ctx.lineTo(ptsA[0].x, padT + usableH);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, padT, 0, padT + usableH);
    grad.addColorStop(0, theme === "dark" ? fillDark : fillLight);
    grad.addColorStop(1, "transparent");
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    drawSmooth(ctx, ptsB);
    ctx.strokeStyle = colorB;
    ctx.lineWidth = 1.6;
    ctx.globalAlpha = showAxes ? 0.92 : 0.85;
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    drawSmooth(ctx, ptsA);
    ctx.strokeStyle = colorA;
    ctx.lineWidth = 1.85;
    ctx.stroke();
    ctx.restore();
    if (!showAxes && ptsA.length > 0 && ptsB.length > 0) {
      const drawTip = (pt: { x: number; y: number }, color: string) => {
        ctx.save();
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.2;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 2.7, 0, Math.PI * 2);
        ctx.globalAlpha = 1;
        ctx.fill();
        ctx.restore();
      };
      drawTip(ptsB[ptsB.length - 1], colorB);
      drawTip(ptsA[ptsA.length - 1], colorA);
    }

    if (showAxes) {
      ctx.save();
      ctx.font = `10px ${fontMono}`;
      ctx.fillStyle = inkMuted;
      ctx.textBaseline = "top";
      ctx.textAlign = "left";
      ctx.fillText(startLabel, padL, padT + usableH + 6);
      ctx.textAlign = "center";
      ctx.fillText(midLabel, padL + usableW / 2, padT + usableH + 6);
      ctx.textAlign = "right";
      ctx.fillText(nowLabel, w - padR, padT + usableH + 6);
      ctx.restore();
    }
    if (hoverIdx >= 0 && hoverIdx < ptsA.length) {
      const x = ptsA[hoverIdx].x;
      ctx.save();
      ctx.strokeStyle = inkMuted;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(x, padT - 2);
      ctx.lineTo(x, padT + usableH + 2);
      ctx.stroke();
      ctx.restore();

      ctx.beginPath();
      ctx.arc(ptsA[hoverIdx].x, ptsA[hoverIdx].y, 3.6, 0, Math.PI * 2);
      ctx.fillStyle = colorA;
      ctx.fill();

      if (hoverIdx < ptsB.length) {
        ctx.beginPath();
        ctx.arc(ptsB[hoverIdx].x, ptsB[hoverIdx].y, 3.4, 0, Math.PI * 2);
        ctx.fillStyle = colorB;
        ctx.fill();
      }
    }
  }, [
    seriesA,
    seriesB,
    colorAVar,
    colorBVar,
    fillLight,
    fillDark,
    theme,
    unit,
    fixedMax,
    dualScale,
    unitA,
    unitB,
    startLabel,
    midLabel,
    nowLabel,
    showAxes,
    hoverIdx,
    canvasSize.width,
    canvasSize.height,
  ]);

  const updatePointer = (clientX: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const padL = showAxes ? 36 : dualScale ? 38 : 12;
    const padR = showAxes ? 14 : dualScale ? 52 : 12;
    const ratio = Math.max(
      0,
      Math.min(1, (clientX - rect.left - padL) / Math.max(1, rect.width - padL - padR)),
    );
    const idx = Math.round(ratio * (seriesA.length - 1));
    setHoverIdx(idx);
    onHoverChange?.(idx);
  };

  const clearPointer = () => {
    setHoverIdx(-1);
    onHoverChange?.(-1);
  };

  return (
    <div
      className="relative w-full overflow-hidden rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface-hover)] touch-pan-y"
      style={{ height }}
    >
      <canvas
        ref={canvasRef}
        className="block h-full w-full cursor-crosshair"
        onMouseMove={(e) => updatePointer(e.clientX)}
        onMouseLeave={clearPointer}
        onTouchStart={(e) => {
          if (e.touches[0]) updatePointer(e.touches[0].clientX);
        }}
        onTouchMove={(e) => {
          if (e.touches[0]) updatePointer(e.touches[0].clientX);
        }}
        onTouchEnd={clearPointer}
      />
    </div>
  );
}
