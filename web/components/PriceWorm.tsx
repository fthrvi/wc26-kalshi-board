"use client";

import { useEffect, useState } from "react";

const COLORS: Record<string, string> = { home: "#b6ff2e", tie: "#8a8674", away: "#ff3355" };

type Series = { label: string; side: string; points: { ts: number; v: number }[] };

export default function PriceWorm({ legs }: { legs: any[] }) {
  const [series, setSeries] = useState<Series[] | null>(null);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      const out: Series[] = [];
      for (const leg of legs) {
        try {
          const r = await fetch(`/api/candles/${leg.ticker}`, { cache: "no-store" });
          const j = await r.json();
          const points = (j.candles ?? [])
            .filter((c: any) => c.close != null)
            .map((c: any) => ({ ts: c.ts, v: c.close }));
          if (points.length > 1) out.push({ label: leg.label, side: leg.side, points });
        } catch {
          /* skip leg */
        }
      }
      if (alive) setSeries(out);
    };
    load();
    const t = setInterval(load, 120_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [legs]);

  if (!series) return <p className="mono dimnote">Loading price history…</p>;
  if (series.length === 0)
    return <p className="mono dimnote">No price history available (Kalshi hides candles until your API key is added).</p>;

  const all = series.flatMap((s) => s.points);
  const t0 = Math.min(...all.map((p) => p.ts));
  const t1 = Math.max(...all.map((p) => p.ts));
  const W = 560;
  const H = 220;
  const px = (ts: number) => 40 + ((ts - t0) / Math.max(1, t1 - t0)) * (W - 56);
  const py = (v: number) => 10 + (1 - v / 100) * (H - 40);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", display: "block" }}>
      {[0, 25, 50, 75, 100].map((g) => (
        <g key={g}>
          <line x1={40} x2={W - 16} y1={py(g)} y2={py(g)} stroke="#1d4029" strokeDasharray="3 5" />
          <text x={34} y={py(g) + 3} textAnchor="end" fontSize={10} fill="#7d7a6e" fontFamily="var(--font-mono)">
            {g}¢
          </text>
        </g>
      ))}
      {series.map((s) => (
        <g key={s.label}>
          <polyline
            points={s.points.map((p) => `${px(p.ts)},${py(p.v)}`).join(" ")}
            fill="none"
            stroke={COLORS[s.side] ?? "#f2efe6"}
            strokeWidth={2.2}
          />
          <text
            x={px(s.points[s.points.length - 1].ts) - 4}
            y={py(s.points[s.points.length - 1].v) - 7}
            textAnchor="end"
            fontSize={11}
            fill={COLORS[s.side] ?? "#f2efe6"}
            fontFamily="var(--font-mono)"
          >
            {s.label} {s.points[s.points.length - 1].v}¢
          </text>
        </g>
      ))}
    </svg>
  );
}
