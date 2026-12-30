'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { priceTicks } from '@/lib/chart';

export interface ChartPoint {
  /** Epoch ms of the check. */
  t: number;
  dateLabel: string;
  priceCents: number | null;
  priceLabel: string;
}

const PAD = { top: 16, right: 92, bottom: 30, left: 56 };
const LINE = 'var(--color-brand-600)';

export function PriceChart({
  points,
  targetCents,
  targetLabel,
  noPriceLabel,
  formatAxis,
  summary,
}: {
  points: ChartPoint[];
  targetCents: number;
  targetLabel: string;
  noPriceLabel: string;
  /** Axis tick labels, pre-formatted on the server: cents → label. */
  formatAxis: Record<string, string>;
  summary: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const figRef = useRef<HTMLElement>(null);
  // Draw at the real width so text keeps its size on phones (no viewBox shrinking).
  const [W, setW] = useState(720);
  useEffect(() => {
    const el = figRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      if (entry) setW(Math.max(280, Math.round(entry.contentRect.width)));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = W < 480 ? 220 : 260;
  const narrow = W < 480;
  const titleId = useId();

  const priced = points.filter((p) => p.priceCents !== null) as Array<
    ChartPoint & { priceCents: number }
  >;
  const ticks = priceTicks(
    points.map((p) => p.priceCents),
    targetCents,
  );
  const yMin = ticks[0] ?? 0;
  const yMax = ticks.at(-1) ?? 1;
  const t0 = points[0]?.t ?? 0;
  const t1 = points.at(-1)?.t ?? 1;
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const x = (t: number) => PAD.left + (t1 === t0 ? plotW / 2 : ((t - t0) / (t1 - t0)) * plotW);
  const y = (v: number) => PAD.top + plotH - ((v - yMin) / (yMax - yMin || 1)) * plotH;

  // Split the line where a check found no price, so gaps stay visible.
  const segments: Array<Array<{ x: number; y: number }>> = [];
  let current: Array<{ x: number; y: number }> = [];
  for (const p of points) {
    if (p.priceCents === null) {
      if (current.length) segments.push(current);
      current = [];
    } else current.push({ x: x(p.t), y: y(p.priceCents) });
  }
  if (current.length) segments.push(current);
  const path = (seg: Array<{ x: number; y: number }>) =>
    seg.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const area = (seg: Array<{ x: number; y: number }>) =>
    seg.length < 2
      ? ''
      : `${path(seg)} L${seg.at(-1)?.x.toFixed(1)},${PAD.top + plotH} L${seg[0]?.x.toFixed(1)},${PAD.top + plotH} Z`;

  const last = priced.at(-1);
  const xTickIdx =
    points.length <= 1
      ? [0]
      : narrow
        ? [0, points.length - 1]
        : [0, Math.floor((points.length - 1) / 2), points.length - 1];

  const nearest = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg || points.length === 0) return null;
    const rect = svg.getBoundingClientRect();
    const px = ((clientX - rect.left) / rect.width) * W;
    let best = 0;
    points.forEach((p, i) => {
      if (Math.abs(x(p.t) - px) < Math.abs(x((points[best] as ChartPoint).t) - px)) best = i;
    });
    return best;
  };

  const a = active !== null ? points[active] : null;
  const tipLeft = a ? (x(a.t) / W) * 100 : 0;

  return (
    <figure ref={figRef} className="relative">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full touch-none select-none outline-none focus-visible:ring-2 focus-visible:ring-brand-500 rounded-xl"
        role="img"
        aria-labelledby={titleId}
        tabIndex={0}
        onPointerMove={(e) => setActive(nearest(e.clientX))}
        onPointerDown={(e) => setActive(nearest(e.clientX))}
        onPointerLeave={() => setActive(null)}
        onBlur={() => setActive(null)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
            e.preventDefault();
            const d = e.key === 'ArrowRight' ? 1 : -1;
            setActive((i) =>
              Math.min(points.length - 1, Math.max(0, (i ?? (d > 0 ? -1 : points.length)) + d)),
            );
          } else if (e.key === 'Escape') setActive(null);
        }}
      >
        <title id={titleId}>{summary}</title>
        {/* grid + y axis */}
        {ticks.map((v) => (
          <g key={v}>
            <line
              x1={PAD.left}
              x2={PAD.left + plotW}
              y1={y(v)}
              y2={y(v)}
              stroke="var(--color-ink-100)"
              strokeWidth={1}
            />
            <text
              x={PAD.left - 8}
              y={y(v)}
              dy="0.32em"
              textAnchor="end"
              className="fill-ink-500 text-[11px]"
            >
              {formatAxis[String(v)] ?? ''}
            </text>
          </g>
        ))}
        {/* x labels */}
        {[...new Set(xTickIdx)].map((i) => {
          const p = points[i];
          if (!p) return null;
          const anchor =
            points.length === 1
              ? 'middle'
              : i === 0
                ? 'start'
                : i === points.length - 1
                  ? 'end'
                  : 'middle';
          return (
            <text
              key={i}
              x={x(p.t)}
              y={H - 8}
              textAnchor={anchor}
              className="fill-ink-500 text-[11px]"
            >
              {p.dateLabel}
            </text>
          );
        })}
        {/* area wash + line */}
        {segments.map((s, i) => (
          <path key={`a${i}`} d={area(s)} fill={LINE} opacity={0.1} />
        ))}
        {/* target reference line: dashed, secondary text color, named at its end */}
        <line
          x1={PAD.left}
          x2={PAD.left + plotW}
          y1={y(targetCents)}
          y2={y(targetCents)}
          stroke="var(--color-ink-500)"
          strokeWidth={1.5}
          strokeDasharray="6 4"
        />
        <text
          x={PAD.left + plotW + 6}
          y={y(targetCents)}
          dy="0.32em"
          className="fill-ink-700 text-[11px] font-semibold"
        >
          {targetLabel}
        </text>
        {segments.map((s, i) => (
          <path
            key={`l${i}`}
            d={path(s)}
            fill="none"
            stroke={LINE}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ))}
        {/* single isolated points still need a mark */}
        {segments
          .filter((s) => s.length === 1)
          .map((s, i) => (
            <circle
              key={`p${i}`}
              cx={s[0]?.x}
              cy={s[0]?.y}
              r={4}
              fill={LINE}
              stroke="var(--color-surface)"
              strokeWidth={2}
            />
          ))}
        {/* end dot + end value label */}
        {last && (
          <>
            <circle
              cx={x(last.t)}
              cy={y(last.priceCents)}
              r={4.5}
              fill={LINE}
              stroke="var(--color-surface)"
              strokeWidth={2}
            />
            {Math.abs(y(last.priceCents) - y(targetCents)) > 14 && (
              <text
                x={PAD.left + plotW + 6}
                y={y(last.priceCents)}
                dy="0.32em"
                className="fill-ink-900 text-[12px] font-bold"
              >
                {last.priceLabel}
              </text>
            )}
          </>
        )}
        {/* crosshair */}
        {a && (
          <g pointerEvents="none">
            <line
              x1={x(a.t)}
              x2={x(a.t)}
              y1={PAD.top}
              y2={PAD.top + plotH}
              stroke="var(--color-ink-400)"
              strokeWidth={1}
            />
            {a.priceCents !== null && (
              <circle
                cx={x(a.t)}
                cy={y(a.priceCents)}
                r={5}
                fill={LINE}
                stroke="var(--color-surface)"
                strokeWidth={2}
              />
            )}
          </g>
        )}
      </svg>
      {a && (
        <div
          role="status"
          className="pointer-events-none absolute top-0 -translate-x-1/2 rounded-xl bg-ink-900 px-3 py-2 text-xs text-on-fill shadow-lift"
          style={{ left: `clamp(4.5rem, ${tipLeft}%, calc(100% - 4.5rem))` }}
        >
          <div className="text-ink-200">{a.dateLabel}</div>
          <div className="mt-0.5 flex items-center gap-1.5 text-sm font-bold">
            <span
              aria-hidden
              className="inline-block h-0.5 w-3 rounded"
              style={{ background: LINE }}
            />
            {a.priceCents === null ? noPriceLabel : a.priceLabel}
          </div>
          <div className="mt-0.5 text-ink-200">{targetLabel}</div>
        </div>
      )}
    </figure>
  );
}
