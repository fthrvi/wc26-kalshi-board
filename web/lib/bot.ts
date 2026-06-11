import { buildBoard, type BoardMatch, type MarketLeg } from "./board";
import { getBalance, getPositions, type Position } from "./kalshi";

export type Suggestion = {
  matchId: string;
  matchLabel: string;
  kickoff: string;
  ticker: string;
  legLabel: string;
  modelPct: number;
  priceCents: number; // ask if available, else mid
  edgePts: number;
  kellyFrac: number; // quarter-Kelly fraction of bankroll
  stakeUsd: number;
  contracts: number;
  alreadyHeld: number;
  volume: number | null;
  liquidity: "thin" | "ok" | "deep";
};

const MIN_EDGE_PTS = Number(process.env.BOT_MIN_EDGE_PTS ?? 3);
const MAX_STAKE_USD = Number(process.env.BOT_MAX_STAKE_USD ?? 25);
// Below this contract volume the price is unreliable and any model "edge" is
// almost certainly noise, not value. Early/obscure markets are very thin.
const MIN_VOLUME = Number(process.env.BOT_MIN_VOLUME ?? 5000);

function legPrice(leg: MarketLeg): number | null {
  return leg.yesAsk ?? leg.cents; // buy at the ask when we know it
}

function liquidityTier(vol: number | null): "thin" | "ok" | "deep" {
  if (vol == null || vol < MIN_VOLUME) return "thin";
  if (vol < 50_000) return "ok";
  return "deep";
}

/** Quarter-Kelly for a binary contract bought at price c (cents) with model prob p. */
export function quarterKelly(p: number, cents: number): number {
  const c = cents / 100;
  if (c <= 0 || c >= 1) return 0;
  const full = (p - c) / (1 - c);
  return Math.max(0, full / 4);
}

export async function getSuggestions(): Promise<{
  authed: boolean;
  balanceCents: number | null;
  suggestions: Suggestion[];
  positions: Position[];
}> {
  const board = await buildBoard();
  const [balanceCents, positions] = await Promise.all([
    getBalance().catch(() => null),
    getPositions().catch(() => [] as Position[]),
  ]);
  const held = new Map(positions.map((p) => [p.ticker, p.contracts]));
  const bankroll = balanceCents != null ? balanceCents / 100 : null;

  const suggestions: Suggestion[] = [];
  for (const m of board.matches) {
    if (!m.model || !m.market) continue;
    // Only bet PRE-MATCH: the model is a pre-kickoff estimate, so comparing it to
    // a live or settled market (which already prices the current scoreline) is
    // invalid. Status 1 = scheduled; 0 = finished, 3 = live are excluded.
    if (m.status !== 1) continue;
    for (const leg of m.market.legs) {
      const price = legPrice(leg);
      if (price == null || leg.edgePts == null) continue;
      // Skip illiquid markets: a model "edge" against a near-empty book is noise.
      if ((leg.volume ?? 0) < MIN_VOLUME) continue;
      const p = leg.modelPct / 100;
      const edge = p * 100 - price; // edge against the actual buy price
      if (edge < MIN_EDGE_PTS) continue;
      const frac = quarterKelly(p, price);
      if (frac <= 0) continue;
      const rawStake = bankroll != null ? bankroll * frac : MAX_STAKE_USD;
      const stakeUsd = Math.min(rawStake, MAX_STAKE_USD);
      const contracts = Math.max(1, Math.floor((stakeUsd * 100) / price));
      suggestions.push({
        matchId: m.id,
        matchLabel: `${m.home?.name ?? "?"} v ${m.away?.name ?? "?"}`,
        kickoff: m.utcDate,
        ticker: leg.ticker,
        legLabel: leg.label,
        modelPct: leg.modelPct,
        priceCents: price,
        edgePts: Math.round(edge * 10) / 10,
        kellyFrac: Math.round(frac * 10000) / 10000,
        stakeUsd: Math.round(stakeUsd * 100) / 100,
        contracts,
        alreadyHeld: held.get(leg.ticker) ?? 0,
        volume: leg.volume,
        liquidity: liquidityTier(leg.volume),
      });
    }
  }
  suggestions.sort((a, b) => b.edgePts - a.edgePts);
  return { authed: board.kalshiAuthed, balanceCents, suggestions, positions };
}
