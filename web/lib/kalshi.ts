import crypto from "node:crypto";
import type { Fixture } from "./fifa";
import { getSecret } from "./secrets";

const BASE = "https://api.elections.kalshi.com";
const SERIES = "KXWCGAME";

export type KalshiLeg = {
  ticker: string;
  label: string; // team name or "Tie"
  side: "home" | "away" | "tie" | null;
  yesBid: number | null;
  yesAsk: number | null;
  last: number | null;
  mid: number | null;
  prevMid: number | null; // previous trade/price, for 24h change arrow
  volume: number | null;
  volume24h: number | null;
  openInterest: number | null;
  bidSize: number | null; // contracts at best yes bid
  askSize: number | null; // contracts at best yes ask
  status: string;
  result: string | null;
};

export type KalshiEvent = {
  eventTicker: string;
  codes: [string, string];
  date: string; // e.g. 26JUN11
  legs: KalshiLeg[];
};

// Kalshi country code -> FIFA abbreviation, where they differ.
const CODE_ALIASES: Record<string, string> = {
  IRI: "IRN", // IR Iran
  DZA: "ALG", // Algeria
  HTI: "HAI", // Haiti (defensive; Kalshi may use either)
  NGA: "NGA",
};

function toFifaCode(kalshiCode: string): string {
  return CODE_ALIASES[kalshiCode] ?? kalshiCode;
}

function authHeaders(method: string, path: string): Record<string, string> {
  const keyId = getSecret("kalshiKeyId");
  const pem = getSecret("kalshiPrivateKey");
  if (!keyId || !pem) return {};
  const ts = Date.now().toString();
  const msg = ts + method.toUpperCase() + path;
  const signature = crypto
    .sign("sha256", Buffer.from(msg, "utf8"), {
      key: pem,
      padding: crypto.constants.RSA_PKCS1_PSS_PADDING,
      saltLength: crypto.constants.RSA_PSS_SALTLEN_DIGEST,
    })
    .toString("base64");
  return {
    "KALSHI-ACCESS-KEY": keyId,
    "KALSHI-ACCESS-TIMESTAMP": ts,
    "KALSHI-ACCESS-SIGNATURE": signature,
  };
}

export function isAuthed(): boolean {
  return Boolean(getSecret("kalshiKeyId") && getSecret("kalshiPrivateKey"));
}

const cache = new Map<string, { at: number; data: any }>();
const inflight = new Map<string, Promise<any>>();
const MAX_STALE_MS = 120_000; // never serve Kalshi quotes older than 2 min

function sweepCache() {
  if (cache.size < 80) return;
  const cutoff = Date.now() - 600_000;
  for (const [k, v] of cache) if (v.at < cutoff) cache.delete(k);
}

async function kalshiGet(path: string, ttlMs: number): Promise<any> {
  const hit = cache.get(path);
  if (hit && Date.now() - hit.at < ttlMs) return hit.data;
  const pending = inflight.get(path);
  if (pending) return pending;

  const p = (async () => {
    try {
      const res = await fetch(BASE + path, {
        headers: { Accept: "application/json", ...authHeaders("GET", path.split("?")[0]) },
        cache: "no-store",
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) throw new Error(`Kalshi API ${res.status} for ${path}`);
      const data = await res.json();
      cache.set(path, { at: Date.now(), data });
      sweepCache();
      return data;
    } catch (e) {
      // Serve recent-stale on any failure (network/timeout/parse), but cap age.
      if (hit && Date.now() - hit.at < MAX_STALE_MS) return hit.data;
      throw e;
    } finally {
      inflight.delete(path);
    }
  })();
  inflight.set(path, p);
  return p;
}

function num(v: any): number | null {
  return typeof v === "number" ? v : null;
}

/** Kalshi serves prices as dollar strings ("0.8600"); convert to integer cents. */
function dollarsToCents(s: any): number | null {
  const f = typeof s === "string" || typeof s === "number" ? parseFloat(String(s)) : NaN;
  return Number.isFinite(f) ? Math.round(f * 100) : null;
}

/** Prefer a legacy numeric-cents field, else fall back to the *_dollars string. */
function priceCents(m: any, legacy: string, dollars: string): number | null {
  return typeof m[legacy] === "number" ? m[legacy] : dollarsToCents(m[dollars]);
}

/** All KXWCGAME markets (open + settled), grouped by event. Cached ~25s. */
export async function getWorldCupEvents(): Promise<Map<string, KalshiEvent>> {
  const markets: any[] = [];
  let cursor = "";
  for (let page = 0; page < 10; page++) {
    const path =
      `/trade-api/v2/markets?series_ticker=${SERIES}&limit=200` + (cursor ? `&cursor=${cursor}` : "");
    const d = await kalshiGet(path, 25_000);
    markets.push(...(d.markets ?? []));
    cursor = d.cursor;
    if (!cursor || (d.markets ?? []).length === 0) break;
  }

  const events = new Map<string, KalshiEvent>();
  for (const m of markets) {
    const evTicker: string = m.event_ticker ?? "";
    // KXWCGAME-26JUN11MEXRSA -> date 26JUN11, codes MEX/RSA
    const match = evTicker.match(/^KXWCGAME-(\d{2}[A-Z]{3}\d{2})([A-Z]{3})([A-Z]{3})$/);
    if (!match) continue;
    let ev = events.get(evTicker);
    if (!ev) {
      ev = {
        eventTicker: evTicker,
        date: match[1],
        codes: [toFifaCode(match[2]), toFifaCode(match[3])],
        legs: [],
      };
      events.set(evTicker, ev);
    }
    const yesBid = priceCents(m, "yes_bid", "yes_bid_dollars");
    const yesAsk = priceCents(m, "yes_ask", "yes_ask_dollars");
    const last = priceCents(m, "last_price", "last_price_dollars");
    // Mid only when we have a real two-sided book; else fall back to last trade.
    const mid =
      yesBid != null && yesAsk != null && yesAsk > yesBid && yesBid > 0
        ? Math.round((yesBid + yesAsk) / 2)
        : last;
    const fp = (s: any): number | null =>
      Number.isFinite(parseFloat(s)) ? Math.round(parseFloat(s)) : null;
    const volume = typeof m.volume === "number" ? m.volume : fp(m.volume_fp);
    const prevMid = priceCents(m, "previous_price", "previous_price_dollars");
    const suffix = (m.ticker ?? "").split("-").pop() ?? "";
    ev.legs.push({
      ticker: m.ticker,
      label: m.yes_sub_title ?? suffix,
      side: suffix === "TIE" ? "tie" : null, // home/away resolved during fixture matching
      yesBid,
      yesAsk,
      last,
      mid,
      prevMid,
      volume,
      volume24h: fp(m.volume_24h_fp),
      openInterest: fp(m.open_interest_fp),
      bidSize: fp(m.yes_bid_size_fp),
      askSize: fp(m.yes_ask_size_fp),
      status: m.status ?? "unknown",
      result: m.result || null,
    });
  }
  return events;
}

/**
 * Match a FIFA fixture to its Kalshi event by team codes (order-agnostic,
 * alias-corrected) + kickoff date within ±2 days (Kalshi names events by US
 * local date; late UTC kickoffs land on the previous Kalshi day).
 */
export function matchEvent(fixture: Fixture, events: Map<string, KalshiEvent>): KalshiEvent | null {
  if (!fixture.home || !fixture.away) return null;
  const h = fixture.home.abbr;
  const a = fixture.away.abbr;
  const kick = new Date(fixture.utcDate).getTime();
  let best: KalshiEvent | null = null;
  let bestGap = Infinity;
  for (const ev of events.values()) {
    const codesMatch =
      (ev.codes[0] === h && ev.codes[1] === a) || (ev.codes[0] === a && ev.codes[1] === h);
    if (!codesMatch) continue;
    const evDate = parseKalshiDate(ev.date);
    const gap = evDate == null ? 0 : Math.abs(evDate - kick);
    if (gap <= 2 * 86_400_000 && gap < bestGap) {
      best = ev;
      bestGap = gap;
    }
  }
  if (best) {
    for (const leg of best.legs) {
      if (leg.side === "tie") continue;
      const suffix = leg.ticker.split("-").pop() ?? "";
      const code = toFifaCode(suffix);
      leg.side = code === h ? "home" : code === a ? "away" : null;
    }
  }
  return best;
}

/* ───────────── portfolio + trading (authenticated) ───────────── */

async function kalshiAuthedJson(method: string, path: string, body?: any): Promise<any> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...authHeaders(method, path.split("?")[0]),
  };
  if (body) headers["Content-Type"] = "application/json";
  const res = await fetch(BASE + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* leave null */
  }
  if (!res.ok) {
    throw new Error(`Kalshi ${method} ${path.split("?")[0]} → ${res.status}: ${json?.error?.message ?? text.slice(0, 200)}`);
  }
  return json;
}

export async function getBalance(): Promise<number | null> {
  if (!isAuthed()) return null;
  const d = await kalshiAuthedJson("GET", "/trade-api/v2/portfolio/balance");
  if (typeof d?.balance === "number") return d.balance; // cents
  return dollarsToCents(d?.balance_dollars);
}

/** Total mark value of open positions, in cents (portfolio_value). */
export async function getPortfolioValue(): Promise<number | null> {
  if (!isAuthed()) return null;
  const d = await kalshiAuthedJson("GET", "/trade-api/v2/portfolio/balance");
  return typeof d?.portfolio_value === "number" ? d.portfolio_value : null;
}

export type Position = {
  ticker: string;
  contracts: number; // signed: + long yes, - long no (fractional supported)
  exposureCents: number | null;
  realizedPnlCents: number | null;
  totalTradedCents: number | null;
  feesPaidCents: number | null;
};

export async function getPositions(): Promise<Position[]> {
  if (!isAuthed()) return [];
  const out: Position[] = [];
  let cursor = "";
  for (let page = 0; page < 5; page++) {
    const path =
      `/trade-api/v2/portfolio/positions?limit=200&settlement_status=all` +
      (cursor ? `&cursor=${cursor}` : "");
    const d = await kalshiAuthedJson("GET", path);
    for (const p of d?.market_positions ?? []) {
      if (!String(p.ticker ?? "").startsWith(SERIES)) continue;
      // Contracts: legacy integer `position`, else fractional `position_fp` string.
      const contracts =
        typeof p.position === "number"
          ? p.position
          : Number.isFinite(parseFloat(p.position_fp))
            ? parseFloat(p.position_fp)
            : 0;
      out.push({
        ticker: p.ticker,
        contracts,
        exposureCents: num(p.market_exposure) ?? dollarsToCents(p.market_exposure_dollars),
        realizedPnlCents: num(p.realized_pnl) ?? dollarsToCents(p.realized_pnl_dollars),
        totalTradedCents: num(p.total_traded) ?? dollarsToCents(p.total_traded_dollars),
        feesPaidCents: dollarsToCents(p.fees_paid_dollars),
      });
    }
    cursor = d?.cursor;
    if (!cursor || (d?.market_positions ?? []).length === 0) break;
  }
  // Only positions with a real open or settled stake.
  return out.filter((p) => p.contracts !== 0 || (p.totalTradedCents ?? 0) !== 0);
}

export async function placeOrder(input: {
  ticker: string;
  count: number;
  yesPriceCents: number;
}): Promise<any> {
  if (!isAuthed()) throw new Error("Kalshi API key not configured");
  if (!input.ticker.startsWith(SERIES)) throw new Error("Refusing to trade outside KXWCGAME");
  if (!Number.isInteger(input.count) || input.count < 1 || input.count > 1000)
    throw new Error("count must be 1-1000");
  if (!Number.isInteger(input.yesPriceCents) || input.yesPriceCents < 1 || input.yesPriceCents > 99)
    throw new Error("price must be 1-99 cents");
  return kalshiAuthedJson("POST", "/trade-api/v2/portfolio/orders", {
    ticker: input.ticker,
    client_order_id: crypto.randomUUID(),
    action: "buy",
    side: "yes",
    type: "limit",
    count: input.count,
    yes_price: input.yesPriceCents,
  });
}

export type Candle = { ts: number; open: number | null; close: number | null; high: number | null; low: number | null };

export async function getCandles(ticker: string, hours = 48): Promise<Candle[]> {
  // Bucket the window to the minute so repeated polls share one cache key.
  const end = Math.floor(Date.now() / 60_000) * 60;
  const start = end - hours * 3600;
  const path = `/trade-api/v2/series/${SERIES}/markets/${ticker}/candlesticks?start_ts=${start}&end_ts=${end}&period_interval=60`;
  const ohlc = (node: any, field: string) =>
    num(node?.[field]) ?? dollarsToCents(node?.[`${field}_dollars`]);
  const pick = (c: any, field: string) =>
    ohlc(c.price, field) ?? ohlc(c.yes_ask, field) ?? ohlc(c.yes_bid, field);
  try {
    const d = await kalshiGet(path, 60_000);
    return (d?.candlesticks ?? []).map((c: any) => ({
      ts: c.end_period_ts ?? c.ts,
      open: pick(c, "open"),
      close: pick(c, "close"),
      high: pick(c, "high"),
      low: pick(c, "low"),
    }));
  } catch {
    return [];
  }
}

const MONTHS: Record<string, number> = {
  JAN: 0, FEB: 1, MAR: 2, APR: 3, MAY: 4, JUN: 5,
  JUL: 6, AUG: 7, SEP: 8, OCT: 9, NOV: 10, DEC: 11,
};

function parseKalshiDate(d: string): number | null {
  const m = d.match(/^(\d{2})([A-Z]{3})(\d{2})$/);
  if (!m) return null;
  const month = MONTHS[m[2]];
  if (month == null) return null;
  return Date.UTC(2000 + parseInt(m[1], 10), month, parseInt(m[3], 10), 12);
}
