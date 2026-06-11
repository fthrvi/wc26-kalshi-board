import type { Position } from "./kalshi";

export type EnrichedPosition = Position & {
  matchId: string | null;
  matchLabel: string;
  legLabel: string;
  side: "YES" | "NO";
  qty: number;
  modelPct: number | null;
  midCents: number | null;
  markCents: number | null;
  avgCostCents: number | null;
  markPnlCents: number | null;
  result: string | null;
  live: boolean;
};

/**
 * Mark a raw Kalshi position to market using the matched board leg.
 * NO positions (negative contracts) settle on (100 − yesPrice).
 */
export function enrichPosition(p: Position, hit: { match: any; leg: any } | undefined): EnrichedPosition {
  const yesMid: number | null = hit?.leg.cents ?? null;
  const isNo = p.contracts < 0;
  const qty = Math.abs(p.contracts);
  const markCents = yesMid != null ? Math.round(qty * (isNo ? 100 - yesMid : yesMid)) : null;
  const costCents = p.totalTradedCents;
  const avgCostCents = qty > 0 && costCents != null ? Math.round((costCents / qty) * 10) / 10 : null;
  const markPnlCents = markCents != null && costCents != null ? Math.round(markCents - costCents) : null;
  return {
    ...p,
    matchId: hit?.match.id ?? null,
    matchLabel: hit ? `${hit.match.home?.name} v ${hit.match.away?.name}` : p.ticker,
    legLabel: hit?.leg.label ?? p.ticker.split("-").pop() ?? p.ticker,
    side: isNo ? "NO" : "YES",
    qty: Math.round(qty * 100) / 100,
    modelPct: hit?.leg.modelPct ?? null,
    midCents: yesMid,
    markCents,
    avgCostCents,
    markPnlCents,
    result: hit?.leg.result ?? null,
    live: hit?.match.status === 3,
  };
}

export function legIndexFromBoard(matches: any[]): Map<string, { match: any; leg: any }> {
  const idx = new Map<string, { match: any; leg: any }>();
  for (const m of matches) {
    for (const leg of m.market?.legs ?? []) idx.set(leg.ticker, { match: m, leg });
  }
  return idx;
}
