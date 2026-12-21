"use client";

import { useState } from "react";
import { formatIDR, formatIDRCompact } from "@/lib/finance";

interface SeriesPoint {
  monthKey: string;
  label: string;
  collected: number;
  invoiced: number;
}

/**
 * Interactive dual-line Collected vs Invoiced SVG chart styled in the serene monochrome
 * visual language of ideas-2.png while preserving the layout of ideas.mp4.
 */
export function CollectedVsInvoicedChart({ series }: { series: SeriesPoint[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (!series.length) {
    return (
      <div className="flex h-[220px] items-center justify-center text-sm text-[#8b909a]">
        No billing activity in this period yet.
      </div>
    );
  }

  const width = 680;
  const height = 225;
  const padLeft = 58;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 30;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const maxVal = Math.max(
    10_000_000,
    ...series.map((p) => Math.max(p.collected, p.invoiced))
  );
  // Nice rounded upper axis ceiling
  const magnitude = Math.pow(10, Math.floor(Math.log10(maxVal)));
  const niceMax = Math.ceil((maxVal * 1.12) / magnitude) * magnitude;

  const xAt = (i: number) =>
    series.length === 1
      ? padLeft + innerW / 2
      : padLeft + (i / (series.length - 1)) * innerW;

  const yAt = (v: number) => padTop + innerH - (v / niceMax) * innerH;

  const buildSmoothPath = (pts: Array<{ x: number; y: number }>) => {
    if (pts.length === 0) return "";
    if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cx = ((p0.x + p1.x) / 2).toFixed(1);
      d += ` C ${cx} ${p0.y.toFixed(1)}, ${cx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
    }
    return d;
  };

  const collectedPts = series.map((p, i) => ({ x: xAt(i), y: yAt(p.collected) }));
  const invoicedPts = series.map((p, i) => ({ x: xAt(i), y: yAt(p.invoiced) }));

  const collectedPath = buildSmoothPath(collectedPts);
  const invoicedPath = buildSmoothPath(invoicedPts);
  const areaPath =
    collectedPts.length > 0
      ? `${collectedPath} L ${collectedPts[collectedPts.length - 1].x.toFixed(1)} ${(padTop + innerH).toFixed(1)} L ${collectedPts[0].x.toFixed(1)} ${(padTop + innerH).toFixed(1)} Z`
      : "";

  const ticks = [0, 0.33, 0.66, 1].map((t) => Math.round(niceMax * t));
  const activePoint = hoveredIdx !== null ? series[hoveredIdx] : null;
  const activeX = hoveredIdx !== null ? xAt(hoveredIdx) : 0;

  return (
    <div className="relative w-full select-none">
      {activePoint ? (
        <div
          className="pointer-events-none absolute -top-2 z-10 -translate-x-1/2 rounded-2xl border border-white/10 bg-[#0d0f12] px-3.5 py-2 text-xs text-white shadow-xl transition-all duration-150"
          style={{
            left: `${Math.min(84, Math.max(16, (activeX / width) * 100))}%`,
          }}
        >
          <div className="mb-1 font-medium text-white/60">{activePoint.label}</div>
          <div className="flex items-center justify-between gap-4 tabular-nums">
            <span className="flex items-center gap-1.5 text-white/80">
              <span className="h-1.5 w-1.5 rounded-full bg-white" /> Collected
            </span>
            <span className="font-medium">{formatIDR(activePoint.collected)}</span>
          </div>
          <div className="mt-0.5 flex items-center justify-between gap-4 tabular-nums">
            <span className="flex items-center gap-1.5 text-white/60">
              <span className="h-1.5 w-1.5 rounded-full bg-[#8b909a]" /> Invoiced
            </span>
            <span className="text-white/85">{formatIDR(activePoint.invoiced)}</span>
          </div>
        </div>
      ) : null}

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-[225px] w-full overflow-visible"
        role="img"
        aria-label="Collected versus Invoiced revenue chart"
        onMouseLeave={() => setHoveredIdx(null)}
      >
        <defs>
          <linearGradient id="invMistArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#5e7992" stopOpacity="0.18" />
            <stop offset="65%" stopColor="#c5a18a" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Horizontal subtle grid lines */}
        {ticks.map((val, idx) => {
          const y = yAt(val);
          return (
            <g key={idx}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                stroke="rgba(17,18,20,0.06)"
                strokeWidth="1"
              />
              <text
                x={padLeft - 10}
                y={y + 4}
                textAnchor="end"
                className="fill-[#8b909a] text-[10px] tabular-nums"
              >
                {val === 0 ? "0" : formatIDRCompact(val)}
              </text>
            </g>
          );
        })}

        {/* Atmospheric mist fill beneath Collected curve */}
        <path d={areaPath} fill="url(#invMistArea)" />

        {/* Invoiced dashed line */}
        <path
          d={invoicedPath}
          fill="none"
          stroke="#9aa0ab"
          strokeWidth="1.6"
          strokeDasharray="4 4"
        />

        {/* Collected solid ink-black line */}
        <path
          d={collectedPath}
          fill="none"
          stroke="#111214"
          strokeWidth="2.1"
          strokeLinecap="round"
        />

        {/* Hover guide line */}
        {hoveredIdx !== null ? (
          <line
            x1={activeX}
            x2={activeX}
            y1={padTop}
            y2={padTop + innerH}
            stroke="rgba(17,18,20,0.16)"
            strokeDasharray="2 3"
          />
        ) : null}

        {/* Node dots (signature ideas-2.png style) + interactive columns */}
        {series.map((p, i) => {
          const cx = xAt(i);
          const cyC = yAt(p.collected);
          const cyI = yAt(p.invoiced);
          const isHovered = hoveredIdx === i;
          const colW = series.length > 1 ? innerW / (series.length - 1) : innerW;

          return (
            <g
              key={p.monthKey}
              onMouseEnter={() => setHoveredIdx(i)}
              className="cursor-pointer"
            >
              <rect
                x={cx - colW / 2}
                y={padTop}
                width={colW}
                height={innerH + padBottom}
                fill="transparent"
              />
              <circle
                cx={cx}
                cy={cyI}
                r={isHovered ? 4 : 2.3}
                fill="#ffffff"
                stroke="#8b909a"
                strokeWidth="1.4"
              />
              <circle
                cx={cx}
                cy={cyC}
                r={isHovered ? 5 : 3}
                fill={isHovered ? "#111214" : "#ffffff"}
                stroke="#111214"
                strokeWidth="1.8"
              />
              <text
                x={cx}
                y={height - 6}
                textAnchor="middle"
                className={`text-[11px] ${
                  isHovered ? "fill-[#111214] font-medium" : "fill-[#8b909a]"
                }`}
              >
                {p.label}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Legend */}
      <div className="mt-1 flex items-center gap-5 px-2 text-xs text-[#6b707a]">
        <span className="flex items-center gap-2">
          <span className="inline-block h-[2px] w-4 rounded-full bg-[#111214]" />
          Collected
        </span>
        <span className="flex items-center gap-2">
          <span className="inline-block h-[2px] w-4 border-t-2 border-dashed border-[#9aa0ab]" />
          Invoiced
        </span>
      </div>
    </div>
  );
}

/**
 * Obsidian Radial Arc Dial Gauge inspired by "Practice Rhythm" in ideas-2.png
 */
export function RadialArcGauge({
  score,
  label,
}: {
  score: number;
  label: string;
}) {
  const clamped = Math.min(100, Math.max(0, score));
  const r = 74;
  const cx = 100;
  const cy = 96;
  // Semi-circle + slight wrap from -210deg to +30deg (240deg sweep)
  const startAngle = -210;
  const sweep = 240;
  const activeAngle = startAngle + (clamped / 100) * sweep;

  const polar = (deg: number, radius = r) => {
    const rad = (deg * Math.PI) / 180;
    return { x: cx + radius * Math.cos(rad), y: cy + radius * Math.sin(rad) };
  };

  const arcPath = (a0: number, a1: number, radius = r) => {
    const start = polar(a0, radius);
    const end = polar(a1, radius);
    const largeArc = a1 - a0 > 180 ? 1 : 0;
    return `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} A ${radius} ${radius} 0 ${largeArc} 1 ${end.x.toFixed(1)} ${end.y.toFixed(1)}`;
  };

  const needleTip = polar(activeAngle, r - 6);
  const trackTicks = Array.from({ length: 25 }, (_, i) => {
    const deg = startAngle + (i / 24) * sweep;
    const p1 = polar(deg, r - 11);
    const p2 = polar(deg, r - 6);
    const isLit = deg <= activeAngle;
    return { p1, p2, isLit };
  });

  return (
    <div className="flex flex-col items-center">
      <svg
        viewBox="0 0 200 140"
        className="h-[138px] w-[200px]"
        role="img"
        aria-label={`Invoices health score ${clamped} out of 100, ${label}`}
      >
        <defs>
          <linearGradient id="invDialStroke" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#8fa8be" />
            <stop offset="60%" stopColor="#e5dfd8" />
            <stop offset="100%" stopColor="#ffffff" />
          </linearGradient>
        </defs>
        {/* Outer muted track */}
        <path
          d={arcPath(startAngle, startAngle + sweep)}
          fill="none"
          stroke="rgba(255,255,255,0.12)"
          strokeWidth="3"
          strokeLinecap="round"
        />
        {/* Active arc */}
        <path
          d={arcPath(startAngle, activeAngle)}
          fill="none"
          stroke="url(#invDialStroke)"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        {/* Subtle tick marks */}
        {trackTicks.map((t, idx) => (
          <line
            key={idx}
            x1={t.p1.x}
            y1={t.p1.y}
            x2={t.p2.x}
            y2={t.p2.y}
            stroke={t.isLit ? "rgba(255,255,255,0.45)" : "rgba(255,255,255,0.12)"}
            strokeWidth="1.2"
          />
        ))}
        {/* Precision dial needle */}
        <line
          x1={cx}
          y1={cy}
          x2={needleTip.x}
          y2={needleTip.y}
          stroke="rgba(255,255,255,0.75)"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <circle cx={cx} cy={cy} r="3.2" fill="#ffffff" />
        <circle cx={needleTip.x} cy={needleTip.y} r="3" fill="#ffffff" />
      </svg>
      <div className="-mt-6 text-center">
        <div className="text-4xl font-light tracking-tight text-white tabular-nums">
          {clamped}
          <span className="ml-1 text-base font-light text-white/45">/ 100</span>
        </div>
        <div className="mt-1 text-xs font-medium tracking-wide text-white/60">
          {label}
        </div>
      </div>
    </div>
  );
}

/**
 * Bespoke Minimal Micro-Charts (ideas-2.png signature)
 */
export function MicroNodeSparkline({
  values,
  dark = false,
}: {
  values: number[];
  dark?: boolean;
}) {
  const pts = values.length >= 2 ? values : [20, 45, 35, 68, 55, 80];
  const w = 92;
  const h = 32;
  const max = Math.max(...pts, 1);
  const min = Math.min(...pts, 0);
  const span = Math.max(1, max - min);
  const coords = pts.map((v, i) => ({
    x: 4 + (i / (pts.length - 1)) * (w - 8),
    y: h - 5 - ((v - min) / span) * (h - 10),
  }));

  let d = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const cx = ((coords[i].x + coords[i + 1].x) / 2).toFixed(1);
    d += ` C ${cx} ${coords[i].y.toFixed(1)}, ${cx} ${coords[i + 1].y.toFixed(1)}, ${coords[i + 1].x.toFixed(1)} ${coords[i + 1].y.toFixed(1)}`;
  }

  const stroke = dark ? "rgba(255,255,255,0.85)" : "#111214";
  const fill = dark ? "#0b0c0e" : "#ffffff";

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-8 w-[92px] shrink-0" aria-hidden="true">
      <path d={d} fill="none" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" />
      {[coords[1], coords[coords.length - 1]].map((c, idx) => (
        <circle
          key={idx}
          cx={c.x}
          cy={c.y}
          r={idx === 1 ? 2.8 : 2.2}
          fill={idx === 1 ? stroke : fill}
          stroke={stroke}
          strokeWidth="1.4"
        />
      ))}
    </svg>
  );
}

export function MicroDotMatrix({ ratio = 0.6 }: { ratio?: number }) {
  const total = 21; // 7x3 grid like Inner Flow in ideas-2.png
  const filled = Math.round(Math.min(1, Math.max(0, ratio)) * total);
  return (
    <div
      className="grid grid-cols-7 gap-1.5"
      aria-hidden="true"
    >
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={`h-1.5 w-1.5 rounded-full ${
            i < filled ? "bg-[#111214]" : "border border-[#111214]/25 bg-transparent"
          }`}
        />
      ))}
    </div>
  );
}

export function MicroEqualizerBars({ values }: { values?: number[] }) {
  const bars = values?.length ? values : [28, 52, 34, 88, 60, 42, 76, 30, 64, 48, 22, 40];
  const max = Math.max(...bars, 1);
  return (
    <div className="flex h-8 items-end gap-[3px]" aria-hidden="true">
      {bars.map((v, i) => (
        <span
          key={i}
          className={`w-[2.5px] rounded-full ${
            v / max > 0.65 ? "bg-[#111214]" : "bg-[#111214]/25"
          }`}
          style={{ height: `${Math.max(18, Math.round((v / max) * 100))}%` }}
        />
      ))}
    </div>
  );
}

export function FiveDotSpeedRating({
  dots,
  dark = false,
}: {
  dots: number;
  dark?: boolean;
}) {
  return (
    <div className="flex items-center gap-1.5" aria-label={`${dots} out of 5 speed rating`}>
      {Array.from({ length: 5 }, (_, i) => {
        const active = i < dots;
        return (
          <span
            key={i}
            className={`h-2.5 w-2.5 rounded-full transition ${
              active
                ? dark
                  ? "bg-white"
                  : "bg-[#111214]"
                : dark
                  ? "border border-white/30 bg-transparent"
                  : "border border-[#111214]/25 bg-transparent"
            }`}
          />
        );
      })}
    </div>
  );
}

/**
 * Fine Ruler Tick Progress Bar (inspired by "Deep Focus" card in ideas-2.png)
 */
export function RulerProgressBar({
  pct,
  dark = false,
}: {
  pct: number;
  dark?: boolean;
}) {
  const clamped = Math.min(100, Math.max(0, Math.round(pct)));
  const totalTicks = 32;
  const activeTicks = Math.round((clamped / 100) * totalTicks);

  return (
    <div className="w-full" aria-label={`${clamped}% progress`}>
      <div className="flex h-5 items-end justify-between gap-[2px]">
        {Array.from({ length: totalTicks }, (_, i) => {
          const isMajor = i % 8 === 0 || i === totalTicks - 1;
          const isLit = i < activeTicks;
          return (
            <span
              key={i}
              className={`w-[2px] rounded-full transition-colors ${
                isLit
                  ? dark
                    ? "bg-white"
                    : "bg-[#111214]"
                  : dark
                    ? "bg-white/20"
                    : "bg-[#111214]/15"
              }`}
              style={{ height: isMajor ? "18px" : "10px" }}
            />
          );
        })}
      </div>
    </div>
  );
}
