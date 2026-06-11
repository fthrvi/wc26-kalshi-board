import { getFixtures, type Fixture } from "./fifa";
import { getWorldCupEvents, matchEvent, isAuthed, type KalshiLeg } from "./kalshi";
import { predict, edgePts, type Prediction } from "./model";
import { reportForMatch } from "./reports";

export type MarketLeg = {
  ticker: string;
  label: string;
  side: "home" | "tie" | "away";
  cents: number | null;
  yesBid: number | null;
  yesAsk: number | null;
  prevMid: number | null;
  volume: number | null;
  volume24h: number | null;
  openInterest: number | null;
  bidSize: number | null;
  askSize: number | null;
  modelPct: number;
  edgePts: number | null;
  result: string | null;
};

export type BoardMatch = Fixture & {
  model: Prediction | null;
  market: { eventTicker: string; legs: MarketLeg[] } | null;
  reportSlug: string | null;
};

export type Board = {
  generatedAt: string;
  kalshiAuthed: boolean;
  kalshiError: string | null;
  matches: BoardMatch[];
};

export async function buildBoard(): Promise<Board> {
  const fixtures = await getFixtures();
  let events: Awaited<ReturnType<typeof getWorldCupEvents>> | null = null;
  let kalshiError: string | null = null;
  try {
    events = await getWorldCupEvents();
  } catch (e: any) {
    kalshiError = e?.message ?? "Kalshi fetch failed";
  }

  const matches: BoardMatch[] = fixtures.map((fx) => {
    const model = fx.home && fx.away ? predict(fx.home.abbr, fx.away.abbr, fx.venueCountry) : null;
    let market: BoardMatch["market"] = null;
    if (events && fx.home && fx.away && model) {
      const ev = matchEvent(fx, events);
      if (ev) {
        const legs = ev.legs
          .filter((l): l is KalshiLeg & { side: "home" | "tie" | "away" } => l.side != null)
          .map((l) => {
            const modelProb =
              l.side === "home" ? model.pHome : l.side === "tie" ? model.pDraw : model.pAway;
            return {
              ticker: l.ticker,
              label: l.label,
              side: l.side,
              cents: l.mid,
              yesBid: l.yesBid,
              yesAsk: l.yesAsk,
              prevMid: l.prevMid,
              volume: l.volume,
              volume24h: l.volume24h,
              openInterest: l.openInterest,
              bidSize: l.bidSize,
              askSize: l.askSize,
              modelPct: Math.round(modelProb * 1000) / 10,
              edgePts: edgePts(modelProb, l.mid),
              result: l.result,
            };
          });
        const order = { home: 0, tie: 1, away: 2 } as const;
        legs.sort((a, b) => order[a.side] - order[b.side]);
        market = { eventTicker: ev.eventTicker, legs };
      }
    }
    const report =
      fx.home && fx.away ? reportForMatch(fx.home.abbr, fx.away.abbr, fx.utcDate) : null;
    return { ...fx, model, market, reportSlug: report?.slug ?? null };
  });

  return {
    generatedAt: new Date().toISOString(),
    kalshiAuthed: isAuthed(),
    kalshiError,
    matches,
  };
}
