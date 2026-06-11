import fs from "node:fs";
import path from "node:path";
import { getSuggestions } from "./bot";
import { placeOrder } from "./kalshi";

/**
 * Autonomous executor. THREE independent gates must all be satisfied before any
 * real order is placed:
 *   1. env BOT_AUTONOMOUS_ENABLED === "true"   (operator sets this in .env.local)
 *   2. armed === true and now < armedUntil      (set from the UI, auto-expires)
 *   3. mode === "live"                           (else dry-run = simulate only)
 * Plus hard caps: per-order stake, total session spend, max new positions, min edge.
 * A kill switch (disarm) stops everything instantly.
 */

const STATE = path.resolve(process.cwd(), "data", "autostate.json");
const LOG = path.resolve(process.cwd(), "data", "autolog.json");

export type AutoState = {
  armed: boolean;
  mode: "dry" | "live";
  armedUntil: string | null;
  maxStakePerOrderUsd: number;
  maxTotalSpendUsd: number;
  maxNewPositions: number;
  minEdgePts: number;
  spentThisSessionUsd: number;
  placedTickers: string[];
  lastTickAt: string | null;
  lastResult: string | null;
};

const DEFAULT: AutoState = {
  armed: false,
  mode: "dry",
  armedUntil: null,
  maxStakePerOrderUsd: 5,
  maxTotalSpendUsd: 20,
  maxNewPositions: 5,
  minEdgePts: 4,
  spentThisSessionUsd: 0,
  placedTickers: [],
  lastTickAt: null,
  lastResult: null,
};

export function envEnabled(): boolean {
  return process.env.BOT_AUTONOMOUS_ENABLED === "true";
}

export function readState(): AutoState {
  try {
    return { ...DEFAULT, ...JSON.parse(fs.readFileSync(STATE, "utf8")) };
  } catch {
    return { ...DEFAULT };
  }
}

function writeState(s: AutoState) {
  fs.mkdirSync(path.dirname(STATE), { recursive: true });
  fs.writeFileSync(STATE, JSON.stringify(s, null, 2));
}

function appendLog(entry: any) {
  let log: any[] = [];
  try {
    log = JSON.parse(fs.readFileSync(LOG, "utf8"));
  } catch {
    /* empty */
  }
  log.push(entry);
  fs.mkdirSync(path.dirname(LOG), { recursive: true });
  fs.writeFileSync(LOG, JSON.stringify(log, null, 2));
}

export function readLog(): any[] {
  try {
    return JSON.parse(fs.readFileSync(LOG, "utf8"));
  } catch {
    return [];
  }
}

export function arm(opts: Partial<AutoState> & { minutes?: number }): AutoState {
  const now = Date.now();
  const minutes = Math.min(720, Math.max(5, opts.minutes ?? 120));
  const s: AutoState = {
    ...readState(),
    armed: true,
    mode: opts.mode === "live" ? "live" : "dry",
    armedUntil: new Date(now + minutes * 60_000).toISOString(),
    maxStakePerOrderUsd: clamp(opts.maxStakePerOrderUsd, 1, 50, DEFAULT.maxStakePerOrderUsd),
    maxTotalSpendUsd: clamp(opts.maxTotalSpendUsd, 1, 200, DEFAULT.maxTotalSpendUsd),
    maxNewPositions: clamp(opts.maxNewPositions, 1, 20, DEFAULT.maxNewPositions),
    minEdgePts: clamp(opts.minEdgePts, 2, 30, DEFAULT.minEdgePts),
    // reset session counters on (re)arm
    spentThisSessionUsd: 0,
    placedTickers: [],
    lastResult: `armed ${opts.mode === "live" ? "LIVE" : "DRY-RUN"} for ${minutes}m`,
  };
  writeState(s);
  appendLog({ at: new Date(now).toISOString(), event: "arm", mode: s.mode, minutes, caps: { perOrder: s.maxStakePerOrderUsd, total: s.maxTotalSpendUsd, positions: s.maxNewPositions, minEdge: s.minEdgePts } });
  return s;
}

export function disarm(reason = "manual"): AutoState {
  const s = { ...readState(), armed: false, armedUntil: null, lastResult: `disarmed (${reason})` };
  writeState(s);
  appendLog({ at: new Date().toISOString(), event: "disarm", reason });
  return s;
}

function clamp(v: number | undefined, lo: number, hi: number, dflt: number): number {
  if (v == null || !Number.isFinite(v)) return dflt;
  return Math.min(hi, Math.max(lo, v));
}

export type TickResult = {
  ran: boolean;
  state: AutoState;
  placed: any[];
  skippedReason?: string;
};

/** One evaluation round. Safe to call repeatedly (idempotent within caps). */
export async function tick(): Promise<TickResult> {
  let s = readState();

  if (!s.armed) return { ran: false, state: s, placed: [], skippedReason: "not armed" };
  if (s.armedUntil && Date.now() > new Date(s.armedUntil).getTime()) {
    s = disarm("window expired");
    return { ran: false, state: s, placed: [], skippedReason: "window expired" };
  }
  if (s.mode === "live" && !envEnabled()) {
    s = disarm("BOT_AUTONOMOUS_ENABLED not true");
    return { ran: false, state: s, placed: [], skippedReason: "env gate closed" };
  }

  const { suggestions } = await getSuggestions();
  const eligible = suggestions
    .filter((x) => x.edgePts >= s.minEdgePts)
    .filter((x) => x.liquidity !== "thin")
    .filter((x) => x.alreadyHeld === 0)
    .filter((x) => !s.placedTickers.includes(x.ticker))
    .sort((a, b) => b.edgePts - a.edgePts);

  const placed: any[] = [];
  for (const sug of eligible) {
    if (s.placedTickers.length >= s.maxNewPositions) break;
    const stake = Math.min(sug.stakeUsd, s.maxStakePerOrderUsd);
    if (s.spentThisSessionUsd + stake > s.maxTotalSpendUsd) continue;
    const contracts = Math.max(1, Math.floor((stake * 100) / sug.priceCents));

    const entry: any = {
      at: new Date().toISOString(),
      mode: s.mode,
      ticker: sug.ticker,
      legLabel: sug.legLabel,
      matchLabel: sug.matchLabel,
      contracts,
      priceCents: sug.priceCents,
      edgePts: sug.edgePts,
      stakeUsd: Math.round(stake * 100) / 100,
    };

    if (s.mode === "live") {
      try {
        const order = await placeOrder({ ticker: sug.ticker, count: contracts, yesPriceCents: sug.priceCents });
        entry.event = "auto-order";
        entry.orderId = order?.order?.order_id ?? null;
        entry.status = order?.order?.status ?? "submitted";
      } catch (e: any) {
        entry.event = "auto-order-failed";
        entry.error = e?.message ?? "order failed";
        appendLog(entry);
        continue; // don't count failed orders against caps
      }
    } else {
      entry.event = "auto-dry-run";
      entry.status = "simulated";
    }

    appendLog(entry);
    placed.push(entry);
    s.placedTickers.push(sug.ticker);
    s.spentThisSessionUsd = Math.round((s.spentThisSessionUsd + stake) * 100) / 100;
  }

  s.lastTickAt = new Date().toISOString();
  s.lastResult = `${s.mode} tick: ${placed.length} ${s.mode === "live" ? "placed" : "simulated"}, $${s.spentThisSessionUsd.toFixed(2)}/$${s.maxTotalSpendUsd} used`;
  writeState(s);
  return { ran: true, state: s, placed };
}
