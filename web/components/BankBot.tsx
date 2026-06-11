"use client";

import { useState } from "react";
import Link from "next/link";
import { usePoll } from "./usePoll";
import AutoBot from "./AutoBot";

function usd(cents: number | null | undefined): string {
  if (cents == null) return "—";
  return `$${(cents / 100).toFixed(2)}`;
}

function PositionCard({ p }: { p: any }) {
  const pnl = p.markPnlCents;
  const noMark = p.midCents != null ? 100 - p.midCents : null;
  const myMark = p.side === "NO" ? noMark : p.midCents;
  return (
    <Link href={p.matchId ? `/match/${p.matchId}` : "#"} className="slip poscard">
      <div className="slip-top">
        <span>{p.live ? <span className="badge-live"><span className="dot" /> LIVE</span> : "position"}</span>
        <span className="mono">{p.qty} {p.side} @ {p.avgCostCents != null ? `${p.avgCostCents}¢` : "—"}</span>
      </div>
      <div className="pos-body">
        <div>
          <div className="team-name display" style={{ fontSize: 20 }}>
            <span className={`sidetag ${p.side === "NO" ? "no" : "yes"}`}>{p.side}</span> {p.legLabel}
          </div>
          <div className="dimnote mono">{p.matchLabel}</div>
        </div>
        <div className="pos-nums mono">
          <div><span className="k">stake</span><b>{p.totalTradedCents != null ? usd(p.totalTradedCents) : "—"}</b></div>
          <div><span className="k">mark</span><b>{myMark != null ? `${myMark}¢` : "—"}</b></div>
          <div><span className="k">value</span><b>{p.markCents != null ? usd(p.markCents) : "—"}</b></div>
          <div>
            <span className="k">P&L</span>
            <b style={{ color: pnl == null ? "var(--chalk-faint)" : pnl >= 0 ? "var(--lime)" : "var(--cherry)" }}>
              {pnl == null ? "—" : `${pnl >= 0 ? "+" : ""}${usd(pnl)}`}
            </b>
          </div>
        </div>
      </div>
      {p.modelPct != null && p.midCents != null && (
        <div className="track" style={{ margin: "0 14px 12px" }}>
          <div className="bar model" style={{ width: `${p.modelPct}%` }} />
          <div className="tick" style={{ left: `${p.midCents}%` }} />
        </div>
      )}
    </Link>
  );
}

export default function BankBot() {
  const { data, error } = usePoll<any>("/api/bot", 30_000);
  const { data: pf } = usePoll<any>("/api/portfolio", 30_000);
  const [placing, setPlacing] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const place = async (s: any) => {
    const msg = `Place order?\n\n${s.legLabel} — ${s.matchLabel}\n${s.contracts} contracts @ ${s.priceCents}¢ (limit) ≈ $${((s.contracts * s.priceCents) / 100).toFixed(2)}\nModel ${s.modelPct}% vs price ${s.priceCents}¢ → +${s.edgePts} pts edge`;
    if (!window.confirm(msg)) return;
    setPlacing(s.ticker);
    try {
      const r = await fetch("/api/bot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(s),
      });
      const j = await r.json();
      setToast(j.ok ? `Order submitted: ${s.legLabel} ×${s.contracts} @ ${s.priceCents}¢` : `Failed: ${j.error}`);
    } catch (e: any) {
      setToast(`Failed: ${e?.message}`);
    } finally {
      setPlacing(null);
    }
  };

  if (error && !data) return <div className="errbox mono">Bot unavailable: {error}</div>;
  if (!data) return <div className="loading display">Reading the bank…</div>;

  return (
    <main>
      {toast && (
        <div className="errbox mono" style={{ borderColor: "var(--lime)", color: "var(--lime)" }} onClick={() => setToast(null)}>
          {toast} ✕
        </div>
      )}

      <div className="bankstrip">
        <div className="bankcard">
          <div className="k display">Cash</div>
          <div className="v mono">{data.authed ? usd(data.balanceCents) : "—"}</div>
        </div>
        <div className="bankcard">
          <div className="k display">Positions Value</div>
          <div className="v mono">{pf?.portfolioValueCents != null ? usd(pf.portfolioValueCents) : "—"}</div>
        </div>
        <div className="bankcard">
          <div className="k display">Open P&L</div>
          <div
            className="v mono"
            style={{ color: pf?.totalPnlCents == null ? "var(--lime)" : pf.totalPnlCents >= 0 ? "var(--lime)" : "var(--cherry)" }}
          >
            {pf?.totalPnlCents != null ? `${pf.totalPnlCents >= 0 ? "+" : ""}${usd(pf.totalPnlCents)}` : "—"}
          </div>
        </div>
        <div className="bankcard">
          <div className="k display">Bot Candidates</div>
          <div className="v mono">{data.suggestions.length}</div>
        </div>
        {!data.authed && (
          <div className="bankcard warn">
            <div className="k display">API Key Missing</div>
            <div className="dimnote mono">Live public prices already work. Add KALSHI_API_KEY_ID + key file to .env.local (see README) to unlock your bankroll, positions and one-click ordering.</div>
          </div>
        )}
      </div>

      <div className="section-head">
        <h2 className="display">Your Positions</h2>
        <span className="rule" />
      </div>
      {pf?.positions?.length ? (
        <div className="grid">
          {pf.positions.map((p: any) => (
            <PositionCard key={p.ticker} p={p} />
          ))}
        </div>
      ) : (
        <p className="dimnote mono">No open World Cup positions{data.authed ? "" : " (connect your API key)"}.</p>
      )}

      <div className="section-head">
        <h2 className="display">Bot Suggestions</h2>
        <span className="rule" />
        <span className="count mono">pre-match · edge ≥ 3pts · liquid markets only · ¼-Kelly · you approve every order</span>
      </div>
      <div className="calib-note mono">
        ⚠ Edges are <b>model vs market</b>. The model runs on the Elo seeds in <code>data/ratings.json</code> —
        only the opener has a full verified research pass behind it. A big edge on a future match usually means
        the model is overconfident, not that the market is wrong. Trust deep-liquidity edges near kickoff; treat
        the rest as candidates to research first.
      </div>
      {data.suggestions.length === 0 ? (
        <p className="dimnote mono">
          No qualifying spots right now (pre-match, liquid, edge ≥ 3pts).
          {!data.authed && " Stakes show at the default cap until you add your API key (which enables Kelly sizing off your real bankroll)."}
        </p>
      ) : (
        <div className="suggest-table">
          <div className="srow shead mono">
            <span>Leg / match</span><span>model</span><span>price</span><span>edge</span><span>liq · stake</span><span></span>
          </div>
          {data.suggestions.map((s: any) => (
            <div className="srow mono" key={s.ticker}>
              <span className="lbl">
                <b>{s.legLabel}</b> <span className="dimnote">{s.matchLabel}</span>
                {s.alreadyHeld !== 0 && <span className="chip flat mono" style={{ marginLeft: 8 }}>held ×{s.alreadyHeld}</span>}
              </span>
              <span>{s.modelPct}%</span>
              <span>{s.priceCents}¢</span>
              <span className={`chip ${s.edgePts >= 6 ? "warnedge" : "pos"}`}>+{s.edgePts}</span>
              <span>
                <span className={`liq liq-${s.liquidity}`}>{s.liquidity}</span> {s.contracts}×{s.priceCents}¢ ≈ ${s.stakeUsd.toFixed(2)}
              </span>
              <button className="placebtn display" disabled={!data.authed || placing === s.ticker} onClick={() => place(s)}>
                {placing === s.ticker ? "…" : "Place"}
              </button>
            </div>
          ))}
        </div>
      )}

      <AutoBot />

      {data.log?.length > 0 && (
        <>
          <div className="section-head">
            <h2 className="display">Manual Order Log</h2>
            <span className="rule" />
          </div>
          <div className="suggest-table">
            {data.log.map((l: any, i: number) => (
              <div className="srow mono" key={i}>
                <span className="lbl">{l.legLabel} <span className="dimnote">{l.matchLabel}</span></span>
                <span>{new Date(l.at).toLocaleString()}</span>
                <span>{l.contracts} × {l.priceCents}¢</span>
                <span className="dimnote">{l.status}</span>
                <span className="dimnote">{l.orderId ?? ""}</span>
                <span />
              </div>
            ))}
          </div>
        </>
      )}
    </main>
  );
}
