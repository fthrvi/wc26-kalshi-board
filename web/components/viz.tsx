/* Pure SVG visualization primitives — no hooks, safe in client components. */

const LIME = "#b6ff2e";
const CHERRY = "#ff3355";
const CHALK = "#f2efe6";
const DIM = "#b9b5a6";
const FAINT = "#7d7a6e";
const LINE = "#1d4029";

type PlayerLite = { name: string | null; shirt: number; position: number };

function surname(name: string | null): string {
  if (!name) return "";
  const caps = name.split(" ").filter((w) => w.length > 1 && w === w.toUpperCase());
  const pick = caps.length > 0 ? caps.join(" ") : name.split(" ").pop() ?? "";
  return pick.charAt(0) + pick.slice(1).toLowerCase();
}

function formationRows(starters: PlayerLite[], tactics: string | null): PlayerLite[][] {
  const gk = starters.find((p) => p.position === 0) ?? starters[0];
  const field = starters.filter((p) => p !== gk);
  const counts = (tactics ?? "")
    .split("-")
    .map((n) => parseInt(n, 10))
    .filter((n) => Number.isFinite(n) && n > 0);
  const rows: PlayerLite[][] = [[gk]];
  if (counts.reduce((a, b) => a + b, 0) === field.length) {
    let i = 0;
    for (const c of counts) {
      rows.push(field.slice(i, i + c));
      i += c;
    }
  } else {
    for (const code of [1, 2, 3]) {
      const row = field.filter((p) => p.position === code);
      if (row.length) rows.push(row);
    }
    const placed = rows.flat().length;
    if (placed < starters.length) rows.push(field.filter((p) => ![1, 2, 3, 0].includes(p.position)));
  }
  return rows.filter((r) => r.length > 0);
}

function TeamHalf({
  starters,
  tactics,
  color,
  mirror,
}: {
  starters: PlayerLite[];
  tactics: string | null;
  color: string;
  mirror: boolean;
}) {
  const rows = formationRows(starters, tactics);
  const H = 640;
  const xs = (i: number, n: number) => {
    // GK near goal line, outfield rows spread toward halfway line
    const t = n === 1 ? 0.08 : 0.08 + (0.86 * i) / (n - 1);
    const x = 30 + t * 440;
    return mirror ? 1000 - x : x;
  };
  return (
    <g>
      {rows.map((row, ri) => (
        <g key={ri}>
          {row.map((p, pi) => {
            const x = xs(ri, rows.length);
            const y = (H * (pi + 1)) / (row.length + 1);
            return (
              <g key={`${p.shirt}-${pi}`}>
                <circle cx={x} cy={y} r={17} fill={color} stroke="#050d08" strokeWidth={2} />
                <text x={x} y={y + 5} textAnchor="middle" fontSize={14} fontWeight={700} fill="#050d08" fontFamily="var(--font-mono)">
                  {p.shirt}
                </text>
                <text x={x} y={y + 34} textAnchor="middle" fontSize={12} fill={CHALK} fontFamily="var(--font-body)">
                  {surname(p.name)}
                </text>
              </g>
            );
          })}
        </g>
      ))}
    </g>
  );
}

export function Pitch({ home, away }: { home: any; away: any }) {
  if (!home?.starters?.length || !away?.starters?.length) return null;
  return (
    <svg viewBox="0 0 1000 640" style={{ width: "100%", display: "block" }}>
      <rect width="1000" height="640" fill="#0a1d11" />
      {/* mow stripes */}
      {Array.from({ length: 10 }, (_, i) => (
        <rect key={i} x={i * 100} width="100" height="640" fill={i % 2 ? "rgba(255,255,255,0.022)" : "none"} />
      ))}
      <g stroke="#2c5238" strokeWidth="2.5" fill="none">
        <rect x="14" y="14" width="972" height="612" />
        <line x1="500" y1="14" x2="500" y2="626" />
        <circle cx="500" cy="320" r="74" />
        <circle cx="500" cy="320" r="3.5" fill="#2c5238" />
        {/* boxes */}
        <rect x="14" y="166" width="132" height="308" />
        <rect x="14" y="242" width="48" height="156" />
        <rect x="854" y="166" width="132" height="308" />
        <rect x="938" y="242" width="48" height="156" />
        <circle cx="110" cy="320" r="3.5" fill="#2c5238" />
        <circle cx="890" cy="320" r="3.5" fill="#2c5238" />
        <path d="M 146 268 A 74 74 0 0 1 146 372" />
        <path d="M 854 268 A 74 74 0 0 0 854 372" />
      </g>
      <TeamHalf starters={home.starters} tactics={home.tactics} color={LIME} mirror={false} />
      <TeamHalf starters={away.starters} tactics={away.tactics} color={CHERRY} mirror />
      <text x="26" y="44" fontSize="20" fill={LIME} fontFamily="var(--font-display)">
        {home.abbr} {home.tactics ?? ""}
      </text>
      <text x="974" y="44" fontSize="20" fill={CHERRY} textAnchor="end" fontFamily="var(--font-display)">
        {away.abbr} {away.tactics ?? ""}
      </text>
    </svg>
  );
}

export function ScoreHeatmap({
  grid,
  homeAbbr,
  awayAbbr,
  liveScore,
}: {
  grid: number[][];
  homeAbbr: string;
  awayAbbr: string;
  liveScore?: { h: number | null; a: number | null };
}) {
  const cell = 52;
  const pad = 46;
  const max = Math.max(...grid.flat());
  const lab = (i: number) => (i === 5 ? "5+" : String(i));
  return (
    <svg viewBox={`0 0 ${pad + 6 * cell + 8} ${pad + 6 * cell + 8}`} style={{ width: "100%", maxWidth: 420, display: "block" }}>
      <text x={pad + 3 * cell} y={16} textAnchor="middle" fontSize={12} fill={CHERRY} fontFamily="var(--font-mono)" letterSpacing="2">
        {awayAbbr} GOALS →
      </text>
      <text x={14} y={pad + 3 * cell} textAnchor="middle" fontSize={12} fill={LIME} fontFamily="var(--font-mono)" letterSpacing="2" transform={`rotate(-90 14 ${pad + 3 * cell})`}>
        {homeAbbr} GOALS →
      </text>
      {grid.map((row, h) =>
        row.map((p, a) => {
          const x = pad + a * cell;
          const y = pad + h * cell;
          const hot = max > 0 ? p / max : 0;
          const isLive = liveScore?.h != null && liveScore?.a != null && Math.min(liveScore.h, 5) === h && Math.min(liveScore.a, 5) === a;
          return (
            <g key={`${h}-${a}`}>
              <rect x={x} y={y} width={cell - 3} height={cell - 3} fill={LIME} opacity={0.06 + hot * 0.85} rx={2} />
              {isLive && <rect x={x} y={y} width={cell - 3} height={cell - 3} fill="none" stroke="#ffb02e" strokeWidth={2.5} rx={2} />}
              {p >= 0.015 && (
                <text x={x + (cell - 3) / 2} y={y + cell / 2 + 4} textAnchor="middle" fontSize={11.5} fontFamily="var(--font-mono)" fill={hot > 0.55 ? "#050d08" : DIM}>
                  {(p * 100).toFixed(0)}%
                </text>
              )}
            </g>
          );
        })
      )}
      {Array.from({ length: 6 }, (_, i) => (
        <g key={i}>
          <text x={pad + i * cell + (cell - 3) / 2} y={pad - 8} textAnchor="middle" fontSize={11} fill={FAINT} fontFamily="var(--font-mono)">
            {lab(i)}
          </text>
          <text x={pad - 10} y={pad + i * cell + cell / 2 + 2} textAnchor="end" fontSize={11} fill={FAINT} fontFamily="var(--font-mono)">
            {lab(i)}
          </text>
        </g>
      ))}
    </svg>
  );
}

function arc(cx: number, cy: number, r: number, a0: number, a1: number): string {
  const p = (a: number) => [cx + r * Math.cos(a), cy - r * Math.sin(a)];
  const [x0, y0] = p(a0);
  const [x1, y1] = p(a1);
  const large = a0 - a1 > Math.PI ? 1 : 0;
  return `M ${x0} ${y0} A ${r} ${r} 0 ${large} 1 ${x1} ${y1}`;
}

export function TriGauge({
  pHome,
  pDraw,
  pAway,
  homeAbbr,
  awayAbbr,
}: {
  pHome: number;
  pDraw: number;
  pAway: number;
  homeAbbr: string;
  awayAbbr: string;
}) {
  const cx = 160;
  const cy = 150;
  const r = 112;
  const segs = [
    { p: pHome, color: LIME, label: homeAbbr },
    { p: pDraw, color: "#4a5a47", label: "DRAW" },
    { p: pAway, color: CHERRY, label: awayAbbr },
  ];
  let angle = Math.PI;
  const paths = segs.map((s) => {
    const a0 = angle;
    const a1 = angle - Math.PI * s.p;
    angle = a1;
    return { ...s, a0: a0 - 0.008, a1: a1 + 0.008, mid: (a0 + a1) / 2 };
  });
  return (
    <svg viewBox="0 -14 320 189" style={{ width: "100%", maxWidth: 380, display: "block", margin: "0 auto" }}>
      {paths.map((s, i) => (
        <path key={i} d={arc(cx, cy, r, s.a0, s.a1)} stroke={s.color} strokeWidth={30} fill="none" />
      ))}
      {paths.map(
        (s, i) =>
          s.p >= 0.08 && (
            <text
              key={`t${i}`}
              x={cx + (r + 36) * Math.cos(s.mid)}
              y={cy - (r + 36) * Math.sin(s.mid) + 4}
              textAnchor="middle"
              fontSize={13}
              fill={s.color === "#4a5a47" ? DIM : s.color}
              fontFamily="var(--font-mono)"
            >
              {(s.p * 100).toFixed(0)}%
            </text>
          )
      )}
      <text x={cx} y={cy - 26} textAnchor="middle" fontSize={26} fill={CHALK} fontFamily="var(--font-display)">
        {pHome > pAway ? homeAbbr : awayAbbr}
      </text>
      <text x={cx} y={cy - 4} textAnchor="middle" fontSize={11} fill={FAINT} fontFamily="var(--font-mono)" letterSpacing="2">
        {(Math.max(pHome, pAway) * 100).toFixed(0)}% TO WIN
      </text>
    </svg>
  );
}

export function CompareBars({
  rows,
  homeAbbr,
  awayAbbr,
}: {
  rows: { label: string; home: number; away: number; fmt?: (v: number) => string }[];
  homeAbbr: string;
  awayAbbr: string;
}) {
  const W = 460;
  const mid = W / 2;
  const rowH = 52;
  return (
    <svg viewBox={`0 0 ${W} ${rows.length * rowH + 26}`} style={{ width: "100%", display: "block" }}>
      <text x={6} y={14} fontSize={13} fill={LIME} fontFamily="var(--font-display)">{homeAbbr}</text>
      <text x={W - 6} y={14} fontSize={13} fill={CHERRY} textAnchor="end" fontFamily="var(--font-display)">{awayAbbr}</text>
      {rows.map((r, i) => {
        const y = 26 + i * rowH;
        const maxV = Math.max(r.home, r.away) || 1;
        const hw = (r.home / maxV) * (mid - 110);
        const aw = (r.away / maxV) * (mid - 110);
        const fmt = r.fmt ?? ((v: number) => v.toFixed(0));
        return (
          <g key={r.label}>
            <text x={mid} y={y + 12} textAnchor="middle" fontSize={10} fill={FAINT} fontFamily="var(--font-mono)" letterSpacing="2">
              {r.label.toUpperCase()}
            </text>
            <rect x={mid - 50 - hw} y={y + 20} width={hw} height={13} fill={LIME} />
            <rect x={mid + 50} y={y + 20} width={aw} height={13} fill={CHERRY} />
            <text x={mid - 56 - hw} y={y + 31} textAnchor="end" fontSize={12.5} fill={CHALK} fontFamily="var(--font-mono)">
              {fmt(r.home)}
            </text>
            <text x={mid + 56 + aw} y={y + 31} fontSize={12.5} fill={CHALK} fontFamily="var(--font-mono)">
              {fmt(r.away)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function MarketBars({ legs, edgesLive = true }: { legs: any[]; edgesLive?: boolean }) {
  return (
    <div className="mktbars">
      {legs.map((leg) => (
        <div className="mktbar" key={leg.ticker}>
          <div className="mktbar-head">
            <span className="lbl">{leg.label}</span>
            <span className="mono vals">
              model <b>{leg.modelPct}%</b>
              {leg.cents != null && (
                <>
                  {" · "}market <b>{leg.cents}¢</b>
                </>
              )}
            </span>
            {leg.result === "yes" ? (
              <span className="chip won mono">WON</span>
            ) : leg.result === "no" ? (
              <span className="chip flat mono">lost</span>
            ) : !edgesLive ? (
              <span className="chip flat mono">pre-match</span>
            ) : leg.edgePts == null ? (
              <span className="chip flat mono">no quote</span>
            ) : leg.edgePts >= 2 ? (
              <span className="chip pos mono">+{leg.edgePts.toFixed(1)} EV</span>
            ) : leg.edgePts <= -2 ? (
              <span className="chip neg mono">{leg.edgePts.toFixed(1)}</span>
            ) : (
              <span className="chip flat mono">fair</span>
            )}
          </div>
          <div className="track">
            <div className="bar model" style={{ width: `${leg.modelPct}%` }} />
            {leg.cents != null && <div className="tick" style={{ left: `${leg.cents}%` }} />}
          </div>
          {(leg.volume != null || leg.openInterest != null) && (
            <div className="mktmeta mono">
              {leg.yesBid != null && leg.yesAsk != null && <span>{leg.yesBid}–{leg.yesAsk}¢ book</span>}
              {leg.openInterest != null && <span>{fmtK(leg.openInterest)} OI</span>}
              {leg.volume24h != null && <span>{fmtK(leg.volume24h)} 24h</span>}
              {leg.volume != null && <span>{fmtK(leg.volume)} vol</span>}
              {leg.prevMid != null && leg.cents != null && leg.cents !== leg.prevMid && (
                <span style={{ color: leg.cents > leg.prevMid ? "#b6ff2e" : "#ff3355" }}>
                  {leg.cents > leg.prevMid ? "▲" : "▼"}{Math.abs(leg.cents - leg.prevMid)}¢
                </span>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function fmtK(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}k`;
  return String(n);
}

// FIFA v3 timeline Type codes (observed live during WC26 matches).
const TYPE_CHIPS: Record<number, [string, string]> = {
  0: ["GOAL", LIME],
  1: ["AST", "#7fd6ff"],
  2: ["YC", "#ffd02e"],
  3: ["RC", CHERRY],
  7: ["•", FAINT],
  8: ["•", FAINT],
  12: ["SHOT", DIM],
  14: ["SUB", DIM],
  16: ["COR", DIM],
  18: ["FOUL", DIM],
  15: ["OFF", DIM],
  34: ["OG", CHERRY],
  41: ["PEN", "#ffb02e"],
  57: ["SAVE", DIM],
  78: ["•", FAINT],
  79: ["•", FAINT],
  83: ["≈", FAINT],
};

// Anchored text fallback for unmapped types — must NOT match "goalkeeper",
// "goal kick", or "effort on goal".
const TEXT_CHIPS: [RegExp, string, string][] = [
  [/own goal/i, "OG", CHERRY],
  [/\bscores\b|\bgoal!/i, "GOAL", LIME],
  [/\bbooked\b|yellow card/i, "YC", "#ffd02e"],
  [/\bred card\b|sent off/i, "RC", CHERRY],
  [/\bsubstitut/i, "SUB", DIM],
  [/\bVAR\b|video assistant/i, "VAR", "#7fd6ff"],
  [/penalty/i, "PEN", "#ffb02e"],
];

function classify(e: any, desc: string): [string, string] {
  const t = Number(e.Type);
  if (Number.isFinite(t) && TYPE_CHIPS[t]) return TYPE_CHIPS[t];
  const hit = TEXT_CHIPS.find(([re]) => re.test(desc));
  return hit ? [hit[1], hit[2]] : ["·", FAINT];
}

export function EventTimeline({ events }: { events: any[] }) {
  if (!events?.length)
    return <p className="mono" style={{ color: FAINT, fontSize: 12 }}>No events yet.</p>;
  const items = [...events].reverse();
  return (
    <ul className="timeline">
      {items.map((e, i) => {
        const desc =
          (Array.isArray(e.EventDescription) && e.EventDescription[0]?.Description) || "";
        if (!desc) return null;
        const [chip, color] = classify(e, desc);
        const isGoal = chip === "GOAL" || chip === "OG" || chip === "PEN";
        return (
          <li key={e.EventId ?? `${e.Type}-${e.MatchMinute}-${i}`} className={isGoal ? "ev-goal" : ""}>
            <span className="min mono">{e.MatchMinute ?? ""}</span>
            <span className="evchip mono" style={{ color, borderColor: color }}>{chip}</span>
            <span className="desc">{desc}</span>
          </li>
        );
      })}
    </ul>
  );
}

export function SplitBar({ left, right, label }: { left: number; right: number; label: string }) {
  const total = left + right || 1;
  return (
    <div className="splitbar">
      <div className="splitbar-labels mono">
        <span style={{ color: LIME }}>{left.toFixed(0)}%</span>
        <span style={{ color: FAINT, letterSpacing: "0.18em", fontSize: 10 }}>{label.toUpperCase()}</span>
        <span style={{ color: CHERRY }}>{right.toFixed(0)}%</span>
      </div>
      <div className="splitbar-track">
        <div style={{ width: `${(left / total) * 100}%`, background: LIME }} />
        <div style={{ width: `${(right / total) * 100}%`, background: CHERRY }} />
      </div>
    </div>
  );
}
