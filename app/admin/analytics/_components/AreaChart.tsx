"use client";

import { useEffect, useRef, useState } from "react";

export type DataPoint = { label: string; value: number };

const LEFT = 40;
const RIGHT = 16;
const TOP = 12;
const BOTTOM = 32;

/** Rounds the top of the scale up to a tidy whole number. */
function scale(max: number) {
  const step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find((s) => max / s <= 4) ?? Math.ceil(max / 4);
  const top = Math.max(1, Math.ceil(max / step)) * step;
  return { top, ticks: Array.from({ length: top / step + 1 }, (_, i) => i * step) };
}

export function AreaChart({ data, unit, height = 260 }: { data: DataPoint[]; unit: string; height?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    const obs = new ResizeObserver((entries) => setWidth(entries[0].contentRect.width || 600));
    if (box.current) obs.observe(box.current);
    return () => obs.disconnect();
  }, []);

  if (data.length === 0) return <p className="text-base text-muted">No incidents in this period.</p>;

  const plotW = width - LEFT - RIGHT;
  const plotH = height - TOP - BOTTOM;
  const { top, ticks } = scale(Math.max(...data.map((d) => d.value)));
  const x = (i: number) => LEFT + (data.length === 1 ? plotW / 2 : (i / (data.length - 1)) * plotW);
  const y = (v: number) => TOP + plotH - (v / top) * plotH;
  const line = data.map((d, i) => `${i ? "L" : "M"}${x(i)},${y(d.value)}`).join(" ");
  const every = Math.max(1, Math.ceil(data.length / Math.max(2, Math.floor(plotW / 80))));
  const move = (clientX: number) => {
    const rect = box.current?.getBoundingClientRect();
    if (!rect) return;
    const i = Math.round(((clientX - rect.left - LEFT) / plotW) * (data.length - 1));
    setActive(Math.min(data.length - 1, Math.max(0, i || 0)));
  };

  return (
    <div>
      <div
        ref={box}
        className="relative"
        onPointerMove={(e) => move(e.clientX)}
        onPointerDown={(e) => move(e.clientX)}
        onPointerLeave={() => setActive(null)}
      >
        <svg width={width} height={height} role="img" aria-label={`${unit} over time. The same numbers are in the table below.`} className="block max-w-full">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={LEFT} x2={width - RIGHT} y1={y(t)} y2={y(t)} stroke={t ? "var(--color-pale)" : "var(--color-rule-strong)"} />
              <text x={LEFT - 10} y={y(t) + 5} textAnchor="end" fontSize="14" fill="var(--color-muted)">
                {t}
              </text>
            </g>
          ))}
          <path d={`${line} L${x(data.length - 1)},${y(0)} L${x(0)},${y(0)} Z`} fill="var(--color-brand)" fillOpacity="0.1" />
          <path d={line} fill="none" stroke="var(--color-brand)" strokeWidth="2" strokeLinejoin="round" />
          {data.length === 1 && <circle cx={x(0)} cy={y(data[0].value)} r="5" fill="var(--color-brand)" />}
          {data.map((d, i) =>
            i % every === 0 ? (
              <text key={i} x={x(i)} y={height - 8} textAnchor={data.length === 1 ? "middle" : i === 0 ? "start" : i === data.length - 1 ? "end" : "middle"} fontSize="14" fill="var(--color-muted)">
                {d.label}
              </text>
            ) : null
          )}
          {active !== null && data[active] ? (
            <g>
              <line x1={x(active)} x2={x(active)} y1={TOP} y2={y(0)} stroke="var(--color-ink)" />
              <circle cx={x(active)} cy={y(data[active].value)} r="5" fill="var(--color-brand)" stroke="#fff" strokeWidth="2" />
            </g>
          ) : null}
        </svg>
        {active !== null && data[active] ? (
          <div
            className="pointer-events-none absolute top-0 whitespace-nowrap bg-ink px-3 py-2 text-sm text-white"
            style={x(active) > width / 2 ? { right: width - x(active) + 10 } : { left: x(active) + 10 }}
          >
            <span className="font-bold">{data[active].value}</span> {data[active].label}
          </div>
        ) : null}
      </div>
      <details className="mt-2 text-base">
        <summary className="font-semibold text-brand">Show the numbers</summary>
        <table className="mt-2 text-left tabular-nums">
          <tbody>
            {data.map((d, i) => (
              <tr key={i} className="border-b border-rule">
                <th scope="row" className="py-1 pr-8 font-normal text-muted">{d.label}</th>
                <td className="font-semibold">{d.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
