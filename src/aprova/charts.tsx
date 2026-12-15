import { useEffect, useId, useRef, useState } from "react";
import type { ReactElement } from "react";
import { createPortal } from "react-dom";

interface TipState {
  title: string;
  lines: ReadonlyArray<string>;
  x: number;
  y: number;
}

interface ScaleBounds {
  step: number;
  max: number;
}

function niceScale(v: number): ScaleBounds {
  const raw = Math.max(v, 0.001) / 4;
  const p = 10 ** Math.floor(Math.log10(raw));
  const f = raw / p;
  const step = ([1, 2, 2.5, 5, 10].find((x) => x >= f - 1e-9) ?? 10) * p;
  return { step, max: step * Math.max(1, Math.ceil(v / step - 1e-9)) };
}

function fmtTick(v: number): string {
  return Number.isInteger(v)
    ? String(v)
    : v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
}

function monotonePath(points: ReadonlyArray<readonly [number, number]>): string {
  const n = points.length;
  if (n === 0) {
    return "";
  }
  if (n < 3) {
    return points
      .map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`)
      .join("");
  }
  const dx: Array<number> = [];
  const m: Array<number> = [];
  const t: Array<number> = [];
  for (let i = 0; i < n - 1; i += 1) {
    const p0 = points[i];
    const p1 = points[i + 1];
    if (p0 === undefined || p1 === undefined) {
      continue;
    }
    const d = p1[0] - p0[0];
    dx[i] = d;
    m[i] = d === 0 ? 0 : (p1[1] - p0[1]) / d;
  }
  t[0] = m[0] ?? 0;
  t[n - 1] = m[n - 2] ?? 0;
  for (let i = 1; i < n - 1; i += 1) {
    const prev = m[i - 1] ?? 0;
    const cur = m[i] ?? 0;
    t[i] = prev * cur <= 0 ? 0 : (prev + cur) / 2;
  }
  for (let i = 0; i < n - 1; i += 1) {
    const mi = m[i] ?? 0;
    if (mi === 0) {
      t[i] = 0;
      t[i + 1] = 0;
      continue;
    }
    const a = (t[i] ?? 0) / mi;
    const b = (t[i + 1] ?? 0) / mi;
    const s = a * a + b * b;
    if (s > 9) {
      const k = 3 / Math.sqrt(s);
      t[i] = k * a * mi;
      t[i + 1] = k * b * mi;
    }
  }
  const first = points[0];
  if (first === undefined) {
    return "";
  }
  let d = `M${first[0].toFixed(1)} ${first[1].toFixed(1)}`;
  for (let i = 0; i < n - 1; i += 1) {
    const p0 = points[i];
    const p1 = points[i + 1];
    if (p0 === undefined || p1 === undefined) {
      continue;
    }
    const dxi = dx[i] ?? 0;
    const ti = t[i] ?? 0;
    const ti1 = t[i + 1] ?? 0;
    d += `C${(p0[0] + dxi / 3).toFixed(1)} ${(p0[1] + (ti * dxi) / 3).toFixed(1)} ${(p1[0] - dxi / 3).toFixed(1)} ${(p1[1] - (ti1 * dxi) / 3).toFixed(1)} ${p1[0].toFixed(1)} ${p1[1].toFixed(1)}`;
  }
  return d;
}

interface ChartSize {
  ref: React.RefObject<HTMLDivElement | null>;
  w: number;
  h: number;
}

function useChartSize(defaultW: number, defaultH: number): ChartSize {
  const ref = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ w: defaultW, h: defaultH });
  useEffect(() => {
    const el = ref.current;
    if (el === null) {
      return () => {
        // noop
      };
    }
    const measure = (): void => {
      const cw = Math.floor(el.clientWidth);
      const ch = Math.floor(el.clientHeight);
      if (cw > 0 && ch > 0) {
        setSize((prev) => (prev.w === cw && prev.h === ch ? prev : { w: cw, h: ch }));
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => {
      ro.disconnect();
    };
  }, []);
  return { ref, w: size.w, h: size.h };
}

function ChartTooltip({ tip }: { tip: TipState | null }): ReactElement | null {
  if (tip === null) {
    return null;
  }
  const left = Math.min(Math.max(8, tip.x + 14), window.innerWidth - 220);
  const top = Math.max(8, tip.y - 68);
  // Rendered in a portal on <body>: the tooltip is position: fixed with viewport coordinates, and any
  // animated/transformed ancestor (e.g. the page's `.view` rise animation) would otherwise become its
  // containing block and shift it away from the cursor.
  return createPortal(
    <div className="tip" role="status" style={{ left, top }}>
      <b>{tip.title}</b>
      {tip.lines.map((line, i) => (
        <div key={i}>{line}</div>
      ))}
    </div>,
    document.body,
  );
}

const MARGIN = { l: 36, r: 14, t: 14, b: 26 };

export interface LineChartPoint {
  y: number;
  title: string;
  detail: string;
}

export function LineChart({
  points,
  xlabels,
  goal,
  unit = "h",
  label,
  height = 240,
}: {
  points: ReadonlyArray<LineChartPoint>;
  xlabels: ReadonlyArray<{ i: number; text: string }>;
  goal?: number;
  unit?: string;
  label: string;
  height?: number;
}): ReactElement {
  const gid = useId();
  const { ref, w, h } = useChartSize(420, height);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [tip, setTip] = useState<TipState | null>(null);
  const n = points.length;
  const iw = Math.max(20, w - MARGIN.l - MARGIN.r);
  const ih = Math.max(20, h - MARGIN.t - MARGIN.b);
  const maxVal = Math.max(0.5, goal ?? 0, ...points.map((p) => p.y));
  const { step, max } = niceScale(maxVal);
  const xOf = (i: number): number => MARGIN.l + (n > 1 ? i / (n - 1) : 0.5) * iw;
  const yOf = (v: number): number => MARGIN.t + ih - (v / max) * ih;
  const coords: Array<readonly [number, number]> = points.map((p, i) => [xOf(i), yOf(p.y)]);
  const pathD = monotonePath(coords);
  const last = coords[n - 1] ?? [xOf(0), yOf(0)];
  const ticks: Array<number> = [];
  for (let v = 0; v <= max + 1e-9; v += step) {
    ticks.push(v);
  }
  const activePoint = hoverIdx === null ? undefined : points[hoverIdx];

  const focusPoint = (idx: number): void => {
    const pt = points[idx];
    const el = ref.current;
    if (pt === undefined || el === null) {
      return;
    }
    const rect = el.getBoundingClientRect();
    setHoverIdx(idx);
    setTip({ title: pt.title, lines: [pt.detail], x: rect.left + xOf(idx), y: rect.top + yOf(pt.y) });
  };

  const onPointer = (e: React.PointerEvent<SVGRectElement>): void => {
    const rect = e.currentTarget.ownerSVGElement?.getBoundingClientRect();
    if (rect === undefined || n === 0) {
      return;
    }
    const x = e.clientX - rect.left;
    const idx = Math.max(0, Math.min(n - 1, Math.round(((x - MARGIN.l) / iw) * (n - 1))));
    const pt = points[idx];
    if (pt !== undefined) {
      setHoverIdx(idx);
      setTip({ title: pt.title, lines: [pt.detail], x: e.clientX, y: e.clientY });
    }
  };

  return (
    <div
      className="chart"
      ref={ref}
      style={{ height }}
      tabIndex={n > 0 ? 0 : undefined}
      aria-label={`${label}. Use as setas esquerda e direita para navegar nos pontos.`}
      onFocus={() => {
        if (n > 0) {
          focusPoint(hoverIdx ?? n - 1);
        }
      }}
      onBlur={() => {
        setHoverIdx(null);
        setTip(null);
      }}
      onKeyDown={(e) => {
        if (n === 0) {
          return;
        }
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          focusPoint(Math.max(0, (hoverIdx ?? n - 1) - 1));
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          focusPoint(Math.min(n - 1, (hoverIdx ?? 0) + 1));
        }
      }}
    >
      <svg width={w} height={h} viewBox={`0 0 ${String(w)} ${String(h)}`} role="img" aria-label={label}>
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: "var(--primary)" }} stopOpacity="0.28" />
            <stop offset="1" style={{ stopColor: "var(--primary)" }} stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((v) => (
          <g key={v}>
            <line className="ch-grid" x1={MARGIN.l} x2={w - MARGIN.r} y1={yOf(v)} y2={yOf(v)} />
            <text className="ch-txt" x={MARGIN.l - 8} y={yOf(v) + 4} textAnchor="end">
              {fmtTick(v)}
              {unit}
            </text>
          </g>
        ))}
        {xlabels.map((xl) => (
          <text
            key={xl.i}
            className="ch-txt"
            x={Math.min(w - MARGIN.r - 10, Math.max(MARGIN.l + 10, xOf(xl.i)))}
            y={h - 6}
            textAnchor="middle"
          >
            {xl.text}
          </text>
        ))}
        {goal !== undefined && goal > 0 ? (
          <>
            <line className="ch-goal" x1={MARGIN.l} x2={w - MARGIN.r} y1={yOf(goal)} y2={yOf(goal)} />
            <text className="ch-txt ch-goal-t" x={w - MARGIN.r} y={yOf(goal) - 5} textAnchor="end">
              Meta
            </text>
          </>
        ) : null}
        {n > 0 ? (
          <>
            <path
              d={`${pathD}L${xOf(n - 1).toFixed(1)} ${yOf(0).toFixed(1)}L${xOf(0).toFixed(1)} ${yOf(0).toFixed(1)}Z`}
              fill={`url(#${gid})`}
              className="ch-area"
            />
            <path d={pathD} className="ch-line" fill="none" />
            <circle cx={last[0]} cy={last[1]} r="4.5" className="ch-end" />
          </>
        ) : null}
        {hoverIdx !== null && activePoint !== undefined ? (
          <>
            <line className="ch-cross" x1={xOf(hoverIdx)} x2={xOf(hoverIdx)} y1={MARGIN.t} y2={MARGIN.t + ih} />
            <circle className="ch-dot" cx={xOf(hoverIdx)} cy={yOf(activePoint.y)} r="5" />
          </>
        ) : null}
        <rect
          x={MARGIN.l}
          y={MARGIN.t}
          width={iw}
          height={ih}
          fill="transparent"
          className="ch-hit"
          onPointerMove={onPointer}
          onPointerDown={onPointer}
          onPointerLeave={() => {
            setHoverIdx(null);
            setTip(null);
          }}
        />
      </svg>
      <ChartTooltip tip={tip} />
    </div>
  );
}

export interface BarItem {
  label: string;
  value: number;
  goal: number;
  title: string;
  lines: ReadonlyArray<string>;
}

export function BarsChart({
  bars,
  unit = "h",
  label,
  height = 220,
}: {
  bars: ReadonlyArray<BarItem>;
  unit?: string;
  label: string;
  height?: number;
}): ReactElement {
  const { ref, w, h } = useChartSize(400, height);
  const [tip, setTip] = useState<TipState | null>(null);
  const [focusIdx, setFocusIdx] = useState<number | null>(null);
  const n = Math.max(1, bars.length);
  const iw = Math.max(20, w - MARGIN.l - MARGIN.r);
  const ih = Math.max(20, h - MARGIN.t - MARGIN.b);
  const band = iw / n;
  const bw = Math.min(30, band * 0.56);
  const maxVal = Math.max(0.5, ...bars.map((b) => Math.max(b.value, b.goal)));
  const { step, max } = niceScale(maxVal);
  const yOf = (v: number): number => MARGIN.t + ih - (v / max) * ih;
  const ticks: Array<number> = [];
  for (let v = 0; v <= max + 1e-9; v += step) {
    ticks.push(v);
  }

  const focusBar = (idx: number): void => {
    const o = bars[idx];
    const el = ref.current;
    if (o === undefined || el === null) {
      return;
    }
    const rect = el.getBoundingClientRect();
    setFocusIdx(idx);
    setTip({
      title: o.title,
      lines: o.lines,
      x: rect.left + MARGIN.l + band * idx + band / 2,
      y: rect.top + yOf(o.value),
    });
  };

  return (
    <div
      className="chart"
      ref={ref}
      style={{ height }}
      tabIndex={bars.length > 0 ? 0 : undefined}
      aria-label={`${label}. Use as setas esquerda e direita para navegar nas barras.`}
      onFocus={() => {
        if (bars.length > 0) {
          focusBar(focusIdx ?? bars.length - 1);
        }
      }}
      onBlur={() => {
        setFocusIdx(null);
        setTip(null);
      }}
      onKeyDown={(e) => {
        if (bars.length === 0) {
          return;
        }
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          focusBar(Math.max(0, (focusIdx ?? bars.length - 1) - 1));
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          focusBar(Math.min(bars.length - 1, (focusIdx ?? 0) + 1));
        }
      }}
    >
      <svg width={w} height={h} viewBox={`0 0 ${String(w)} ${String(h)}`} role="img" aria-label={label}>
        {ticks.map((v) => (
          <g key={v}>
            <line className="ch-grid" x1={MARGIN.l} x2={w - MARGIN.r} y1={yOf(v)} y2={yOf(v)} />
            <text className="ch-txt" x={MARGIN.l - 8} y={yOf(v) + 4} textAnchor="end">
              {fmtTick(v)}
              {unit}
            </text>
          </g>
        ))}
        {bars.map((o, i) => {
          const x = MARGIN.l + band * i + (band - bw) / 2;
          const y = yOf(o.value);
          const y0 = yOf(0);
          const bh = y0 - y;
          const rr = Math.min(4, bh);
          const barPath =
            bh > 0.5
              ? `M${x.toFixed(1)} ${y0.toFixed(1)}V${(y + rr).toFixed(1)}Q${x.toFixed(1)} ${y.toFixed(1)} ${(x + rr).toFixed(1)} ${y.toFixed(1)}H${(x + bw - rr).toFixed(1)}Q${(x + bw).toFixed(1)} ${y.toFixed(1)} ${(x + bw).toFixed(1)} ${(y + rr).toFixed(1)}V${y0.toFixed(1)}Z`
              : "";
          return (
            <g
              key={`${o.label}-${String(i)}`}
              className="ch-bg"
              onPointerMove={(e) => {
                setTip({ title: o.title, lines: o.lines, x: e.clientX, y: e.clientY });
              }}
              onPointerDown={(e) => {
                setTip({ title: o.title, lines: o.lines, x: e.clientX, y: e.clientY });
              }}
              onPointerLeave={() => {
                setTip(null);
              }}
            >
              <rect x={MARGIN.l + band * i} y={MARGIN.t} width={band} height={ih} fill="transparent" />
              {barPath === "" ? null : (
                <path d={barPath} className={o.value >= o.goal && o.goal > 0 ? "ch-bar met" : "ch-bar"} />
              )}
              {o.goal > 0 ? (
                <line className="ch-goalmark" x1={x - 5} x2={x + bw + 5} y1={yOf(o.goal)} y2={yOf(o.goal)} />
              ) : null}
              <text className="ch-txt" x={x + bw / 2} y={h - 6} textAnchor="middle">
                {o.label}
              </text>
            </g>
          );
        })}
      </svg>
      <ChartTooltip tip={tip} />
    </div>
  );
}

export interface DonutSlice {
  label: string;
  value: number;
  color: string;
  title: string;
  detail: string;
}

export function DonutChart({
  slices,
  centerBig,
  centerSmall,
  label,
  size = 170,
}: {
  slices: ReadonlyArray<DonutSlice>;
  centerBig: string;
  centerSmall: string;
  label: string;
  size?: number;
}): ReactElement {
  const [tip, setTip] = useState<TipState | null>(null);
  const [focusIdx, setFocusIdx] = useState<number | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const rOuter = size / 2 - 4;
  const rInner = rOuter * 0.64;
  const cx = size / 2;
  const cy = size / 2;
  const total = slices.reduce((sum, s) => sum + s.value, 0);
  const pt = (rad: number, angle: number): string =>
    `${(cx + rad * Math.cos(angle)).toFixed(2)} ${(cy + rad * Math.sin(angle)).toFixed(2)}`;

  let a0 = -Math.PI / 2;
  const renderedSlices: Array<{ slice: DonutSlice; d: string; full: boolean }> = [];
  if (total > 0) {
    for (const sl of slices) {
      if (sl.value <= 0) {
        continue;
      }
      const f = sl.value / total;
      const a1 = a0 + f * Math.PI * 2 - 0.0001;
      if (f > 0.9999) {
        renderedSlices.push({ slice: sl, d: "", full: true });
      } else {
        const large = f > 0.5 ? 1 : 0;
        const d = `M${pt(rOuter, a0)}A${rOuter.toFixed(2)} ${rOuter.toFixed(2)} 0 ${String(large)} 1 ${pt(rOuter, a1)}L${pt(rInner, a1)}A${rInner.toFixed(2)} ${rInner.toFixed(2)} 0 ${String(large)} 0 ${pt(rInner, a0)}Z`;
        renderedSlices.push({ slice: sl, d, full: false });
      }
      a0 += f * Math.PI * 2;
    }
  }

  const focusSlice = (idx: number): void => {
    const item = renderedSlices[idx];
    const el = wrapRef.current;
    if (item === undefined || el === null) {
      return;
    }
    const rect = el.getBoundingClientRect();
    setFocusIdx(idx);
    setTip({ title: item.slice.title, lines: [item.slice.detail], x: rect.left + cx, y: rect.top + cy });
  };

  return (
    <div
      ref={wrapRef}
      className="chart"
      style={{ width: size, height: size }}
      tabIndex={renderedSlices.length > 0 ? 0 : undefined}
      aria-label={`${label}. Use as setas esquerda e direita para navegar nas fatias.`}
      onFocus={() => {
        if (renderedSlices.length > 0) {
          focusSlice(focusIdx ?? 0);
        }
      }}
      onBlur={() => {
        setFocusIdx(null);
        setTip(null);
      }}
      onKeyDown={(e) => {
        if (renderedSlices.length === 0) {
          return;
        }
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          focusSlice(Math.max(0, (focusIdx ?? 0) - 1));
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          focusSlice(Math.min(renderedSlices.length - 1, (focusIdx ?? 0) + 1));
        }
      }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${String(size)} ${String(size)}`} role="img" aria-label={label}>
        {total === 0 ? (
          <circle
            cx={cx}
            cy={cy}
            r={(rOuter + rInner) / 2}
            fill="none"
            className="ch-empty"
            strokeWidth={rOuter - rInner}
          />
        ) : (
          renderedSlices.map((item) =>
            item.full ? (
              <circle
                key={item.slice.label}
                cx={cx}
                cy={cy}
                r={(rOuter + rInner) / 2}
                fill="none"
                stroke={item.slice.color}
                strokeWidth={rOuter - rInner}
                className="ch-sl"
                onPointerMove={(e) => {
                  setTip({ title: item.slice.title, lines: [item.slice.detail], x: e.clientX, y: e.clientY });
                }}
                onPointerLeave={() => {
                  setTip(null);
                }}
              />
            ) : (
              <path
                key={item.slice.label}
                d={item.d}
                fill={item.slice.color}
                className="ch-sl"
                onPointerMove={(e) => {
                  setTip({ title: item.slice.title, lines: [item.slice.detail], x: e.clientX, y: e.clientY });
                }}
                onPointerLeave={() => {
                  setTip(null);
                }}
              />
            ),
          )
        )}
        <text x={cx} y={cy + 2} textAnchor="middle" className="ch-big">
          {centerBig}
        </text>
        <text x={cx} y={cy + 20} textAnchor="middle" className="ch-txt">
          {centerSmall}
        </text>
      </svg>
      <ChartTooltip tip={tip} />
    </div>
  );
}

export function SparkChart({
  values,
  color,
  tips,
  label,
  height = 46,
}: {
  values: ReadonlyArray<number>;
  color: string;
  tips: ReadonlyArray<{ title: string; detail: string }>;
  label: string;
  height?: number;
}): ReactElement {
  const gid = useId();
  const { ref, w, h } = useChartSize(150, height);
  const [tip, setTip] = useState<TipState | null>(null);
  const [focusIdx, setFocusIdx] = useState<number | null>(null);
  const n = values.length;
  const max = Math.max(...values, 0.1);
  const pad = 4;
  const xOf = (i: number): number => pad + (n > 1 ? i / (n - 1) : 0.5) * (w - pad * 2);
  const yOf = (v: number): number => h - pad - (v / max) * (h - pad * 2 - 2);
  const coords: Array<readonly [number, number]> = values.map((v, i) => [xOf(i), yOf(v)]);
  const d = monotonePath(coords);
  const last = coords[n - 1] ?? [xOf(0), yOf(0)];

  const onPointer = (e: React.PointerEvent<SVGRectElement>): void => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (n === 0) {
      return;
    }
    const idx = Math.max(
      0,
      Math.min(n - 1, Math.round(((e.clientX - rect.left - pad) / Math.max(1, w - pad * 2)) * (n - 1))),
    );
    const t = tips[idx];
    if (t !== undefined) {
      setTip({ title: t.title, lines: [t.detail], x: e.clientX, y: e.clientY });
    }
  };

  const focusSpark = (idx: number): void => {
    const t = tips[idx];
    const el = ref.current;
    if (t === undefined || el === null) {
      return;
    }
    const rect = el.getBoundingClientRect();
    setFocusIdx(idx);
    setTip({ title: t.title, lines: [t.detail], x: rect.left + xOf(idx), y: rect.top + yOf(values[idx] ?? 0) });
  };

  return (
    <div
      className="chart"
      ref={ref}
      style={{ height }}
      tabIndex={n > 0 ? 0 : undefined}
      aria-label={`${label}. Use as setas esquerda e direita para navegar.`}
      onFocus={() => {
        if (n > 0) {
          focusSpark(focusIdx ?? n - 1);
        }
      }}
      onBlur={() => {
        setFocusIdx(null);
        setTip(null);
      }}
      onKeyDown={(e) => {
        if (n === 0) {
          return;
        }
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          focusSpark(Math.max(0, (focusIdx ?? n - 1) - 1));
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          focusSpark(Math.min(n - 1, (focusIdx ?? 0) + 1));
        }
      }}
    >
      <svg width={w} height={h} viewBox={`0 0 ${String(w)} ${String(h)}`} role="img" aria-label={label}>
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity="0.3" />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {n > 0 ? (
          <>
            <path
              d={`${d}L${xOf(n - 1).toFixed(1)} ${String(h - pad)}L${xOf(0).toFixed(1)} ${String(h - pad)}Z`}
              fill={`url(#${gid})`}
            />
            <path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx={last[0]} cy={last[1]} r="3.5" fill={color} className="ch-ring" />
          </>
        ) : null}
        <rect
          width={w}
          height={h}
          fill="transparent"
          className="ch-hit"
          onPointerMove={onPointer}
          onPointerDown={onPointer}
          onPointerLeave={() => {
            setTip(null);
          }}
        />
      </svg>
      <ChartTooltip tip={tip} />
    </div>
  );
}