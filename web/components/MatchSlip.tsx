"use client";

import Link from "next/link";
import type { BoardMatch } from "@/lib/board";
import { MarketBars } from "./viz";

export const STATUS = { FINISHED: 0, SCHEDULED: 1, LIVE: 3 } as const;

export function isLive(m: { status: number }) {
  return m.status === STATUS.LIVE;
}
export function isFinished(m: { status: number }) {
  return m.status === STATUS.FINISHED;
}
export function isScheduled(m: { status: number }) {
  return m.status === STATUS.SCHEDULED;
}
export function isUnknownStatus(m: { status: number }) {
  return !isLive(m) && !isFinished(m) && !isScheduled(m);
}

export function kickoffLabel(utcDate: string) {
  if (!utcDate) return "TBD";
  return new Date(utcDate).toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function countdown(utcDate: string, now: number | null): string | null {
  if (now == null || !utcDate) return null;
  const ms = new Date(utcDate).getTime() - now;
  if (ms <= 0 || ms > 48 * 3_600_000) return null;
  const h = Math.floor(ms / 3_600_000);
  const min = Math.floor((ms % 3_600_000) / 60_000);
  if (h === 0 && min === 0) return "in <1m";
  return h > 0 ? `in ${h}h ${min}m` : `in ${min}m`;
}

export function MatchSlip({ m, now }: { m: BoardMatch; now?: number | null }) {
  const live = isLive(m);
  const done = isFinished(m);
  const scheduled = isScheduled(m);
  const homeName = m.home?.name ?? m.placeholderHome ?? "TBD";
  const awayName = m.away?.name ?? m.placeholderAway ?? "TBD";
  const cd = scheduled ? countdown(m.utcDate, now ?? null) : null;

  return (
    <Link href={`/match/${m.id}`} className={`slip ${live ? "is-live" : ""}`}>
      <div className="slip-top">
        <span>{m.group ?? m.stage}</span>
        {live ? (
          <span className="badge-live">
            <span className="dot" /> LIVE {m.matchTime ?? ""}
          </span>
        ) : done ? (
          <span className="badge-ft">FT</span>
        ) : scheduled ? (
          <span className="mono">
            {cd ? <b style={{ color: "var(--amber)" }}>{cd}</b> : null} {kickoffLabel(m.utcDate)}
          </span>
        ) : (
          <span className="badge-ft">STATUS {m.status}</span>
        )}
      </div>

      <div className="slip-teams">
        <span className="team-name display">{homeName}</span>
        <span className={`team-score mono ${m.home?.score == null ? "pending" : ""}`}>
          {m.home?.score ?? "–"}
        </span>
        <span className="team-name display">{awayName}</span>
        <span className={`team-score mono ${m.away?.score == null ? "pending" : ""}`}>
          {m.away?.score ?? "–"}
        </span>
      </div>

      {m.model && (
        <>
          <div className="probbar">
            <span className="h" style={{ width: `${m.model.pHome * 100}%` }} />
            <span className="d" style={{ width: `${m.model.pDraw * 100}%` }} />
            <span className="a" style={{ width: `${m.model.pAway * 100}%` }} />
          </div>
          <div className="problabels mono">
            <span>{(m.model.pHome * 100).toFixed(0)}%</span>
            <span>draw {(m.model.pDraw * 100).toFixed(0)}%</span>
            <span>{(m.model.pAway * 100).toFixed(0)}%</span>
          </div>
          <div className="xgline mono">
            exp. goals {m.model.lambdaHome.toFixed(1)} — {m.model.lambdaAway.toFixed(1)} · likely{" "}
            {m.model.topScores
              .slice(0, 2)
              .map((s) => `${s.h}-${s.a}`)
              .join(", ")}
          </div>
        </>
      )}

      {m.market && m.market.legs.length > 0 && (
        <div className="slip-market">
          <MarketBars legs={m.market.legs} edgesLive={scheduled} />
        </div>
      )}

      <div className="slip-foot">
        <span>{m.venue ?? ""}{m.city ? ` · ${m.city}` : ""}</span>
        {m.reportSlug && <span className="report">Report ▸</span>}
      </div>
    </Link>
  );
}
