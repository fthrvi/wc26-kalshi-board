"use client";

import Link from "next/link";
import { usePoll } from "./usePoll";
import { kickoffLabel, isLive, isFinished, isScheduled } from "./MatchSlip";
import { Pitch, ScoreHeatmap, TriGauge, CompareBars, MarketBars, EventTimeline, SplitBar } from "./viz";
import PriceWorm from "./PriceWorm";
import CoachAnalysis from "./CoachAnalysis";
import AiTake from "./AiTake";

function Bench({ team, color }: { team: any; color: string }) {
  if (!team) return null;
  return (
    <div className="benchcol">
      <div className="bench-label" style={{ color }}>{team.name} — bench</div>
      <div className="bench mono">
        {team.bench.map((p: any) => `${p.shirt} ${p.name}`).join(" · ")}
      </div>
      {team.coach && <div className="bench-label">Coach — {team.coach}</div>}
    </div>
  );
}

export default function LiveMatch({ id }: { id: string }) {
  const { data, error } = usePoll<any>(`/api/match/${id}`, 20_000);

  if (error && !data) return <div className="errbox mono">Match unavailable: {error}</div>;
  if (!data) return <div className="loading display">Pulling the team sheets…</div>;
  if (data.error) return <div className="errbox mono">{data.error}</div>;

  const m = data.summary;
  const d = data.detail;
  const live = isLive(m);
  const homeName = m.home?.name ?? m.placeholderHome ?? "TBD";
  const awayName = m.away?.name ?? m.placeholderAway ?? "TBD";
  const hasXI = d?.home?.starters?.length > 0 && d?.away?.starters?.length > 0;

  return (
    <main>
      <div className="scoreboard">
        <div className="big display">
          <span>{homeName}</span>
          <span className="score">
            {m.home?.score ?? "–"}:{m.away?.score ?? "–"}
          </span>
          <span>{awayName}</span>
        </div>
        <div className="meta mono">
          {m.group ?? m.stage} · {m.venue ?? ""} {m.city ? `· ${m.city}` : ""} ·{" "}
          {live ? (
            <span className="badge-live"><span className="dot" /> LIVE {d?.matchTime ?? m.matchTime ?? ""}</span>
          ) : isFinished(m) ? (
            "FULL TIME"
          ) : isScheduled(m) ? (
            kickoffLabel(m.utcDate)
          ) : (
            `STATUS ${m.status} — possibly postponed`
          )}
          {d?.attendance ? ` · att ${d.attendance}` : ""}
        </div>
        {d?.possession && (
          <div style={{ maxWidth: 420, margin: "18px auto 0" }}>
            <SplitBar left={d.possession.home} right={d.possession.away} label="possession" />
          </div>
        )}
      </div>

      {data.positions && data.positions.length > 0 && (
        <div className="panel yourpos">
          <h3 className="display">Your Position <span className="tag mono">live on Kalshi</span></h3>
          <div className="ypos-grid">
            {data.positions.map((p: any) => {
              const pnl = p.markPnlCents;
              const myMark = p.midCents != null ? (p.side === "NO" ? 100 - p.midCents : p.midCents) : null;
              return (
                <div className="ypos" key={p.ticker}>
                  <div className="ypos-head">
                    <span className={`sidetag ${p.side === "NO" ? "no" : "yes"}`}>{p.side}</span>
                    <b>{p.legLabel}</b>
                    {p.result === "yes" && <span className="chip won mono">WON</span>}
                  </div>
                  <div className="ypos-nums mono">
                    <span><i>{p.qty}</i> @ {p.avgCostCents}¢</span>
                    <span>mark <i>{myMark != null ? `${myMark}¢` : "—"}</i></span>
                    <span>stake <i>{p.totalTradedCents != null ? `$${(p.totalTradedCents / 100).toFixed(2)}` : "—"}</i></span>
                    <span style={{ color: pnl == null ? "var(--chalk-faint)" : pnl >= 0 ? "var(--lime)" : "var(--cherry)" }}>
                      P&L <i>{pnl == null ? "—" : `${pnl >= 0 ? "+" : ""}$${(pnl / 100).toFixed(2)}`}</i>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {hasXI && (
        <div className="panel pitch-panel">
          <h3 className="display">On The Pitch <span className="tag mono">confirmed XIs</span></h3>
          <Pitch home={d.home} away={d.away} />
          <div className="cols" style={{ marginTop: 14 }}>
            <Bench team={d.home} color="var(--lime)" />
            <Bench team={d.away} color="var(--cherry)" />
          </div>
        </div>
      )}

      <div className="cols" style={{ marginTop: 18 }}>
        {m.model && (
          <div className="panel">
            <h3 className="display">Win Probability <span className="tag mono">model</span></h3>
            <TriGauge
              pHome={m.model.pHome}
              pDraw={m.model.pDraw}
              pAway={m.model.pAway}
              homeAbbr={m.home?.abbr ?? "HOME"}
              awayAbbr={m.away?.abbr ?? "AWAY"}
            />
            {m.market && m.market.legs.length > 0 && (
              <>
                <div className="bench-label" style={{ marginTop: 18 }}>
                  Kalshi {m.market.eventTicker} — model bar vs market tick
                  {!isScheduled(m) && " · edges hidden (model is pre-match)"}
                </div>
                <MarketBars legs={m.market.legs} edgesLive={isScheduled(m)} />
              </>
            )}
          </div>
        )}

        {m.model && (
          <div className="panel">
            <h3 className="display">Scoreline Heat <span className="tag mono">poisson</span></h3>
            <ScoreHeatmap
              grid={m.model.scoreGrid}
              homeAbbr={m.home?.abbr ?? "H"}
              awayAbbr={m.away?.abbr ?? "A"}
              liveScore={{ h: m.home?.score ?? null, a: m.away?.score ?? null }}
            />
          </div>
        )}
      </div>

      <div className="cols" style={{ marginTop: 18 }}>
        {m.model && (
          <div className="panel">
            <h3 className="display">Head To Head <span className="tag mono">strength</span></h3>
            <CompareBars
              homeAbbr={m.home?.abbr ?? "HOME"}
              awayAbbr={m.away?.abbr ?? "AWAY"}
              rows={[
                { label: "Elo (venue-adj)", home: m.model.eloHome, away: m.model.eloAway },
                {
                  label: "Expected goals",
                  home: m.model.lambdaHome,
                  away: m.model.lambdaAway,
                  fmt: (v: number) => v.toFixed(2),
                },
                {
                  label: "Win probability",
                  home: m.model.pHome * 100,
                  away: m.model.pAway * 100,
                  fmt: (v: number) => `${v.toFixed(0)}%`,
                },
              ]}
            />
          </div>
        )}

        <div className="panel">
          <h3 className="display">Match Events <span className="tag mono">live feed</span></h3>
          <EventTimeline events={data.timeline ?? []} />
        </div>
      </div>

      {m.market && m.market.legs.length > 0 && (
        <div className="panel" style={{ marginTop: 18 }}>
          <h3 className="display">Market Price History <span className="tag mono">Kalshi · ¢ over time</span></h3>
          <PriceWorm legs={m.market.legs} />
        </div>
      )}

      <CoachAnalysis dossiers={data.dossiers} model={m.model} summary={m} />

      <AiTake matchId={m.id} />

      {m.reportSlug && (
        <Link href={`/reports/${m.reportSlug}`} className="panel reportcta display">
          ▸ Read the full analyst report
        </Link>
      )}
    </main>
  );
}
