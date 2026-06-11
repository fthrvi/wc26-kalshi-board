"use client";

import { useEffect, useRef, useState } from "react";
import { usePoll } from "./usePoll";

function fmtCountdown(until: string | null): string {
  if (!until) return "";
  const ms = new Date(until).getTime() - Date.now();
  if (ms <= 0) return "expired";
  const m = Math.floor(ms / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  return `${m}m ${s.toString().padStart(2, "0")}s left`;
}

export default function AutoBot() {
  const { data } = usePoll<any>("/api/bot/auto", 8000);
  const [busy, setBusy] = useState(false);
  const [cfg, setCfg] = useState({ mode: "dry", minutes: 120, maxStakePerOrderUsd: 5, maxTotalSpendUsd: 20, maxNewPositions: 5, minEdgePts: 5 });
  const tickTimer = useRef<any>(null);

  const armed = data?.state?.armed;
  const mode = data?.state?.mode;

  // While armed, drive the executor with a client-side tick every 20s.
  useEffect(() => {
    if (armed) {
      const run = () => fetch("/api/bot/auto", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "tick" }) }).catch(() => {});
      run();
      tickTimer.current = setInterval(run, 20_000);
      return () => clearInterval(tickTimer.current);
    }
  }, [armed]);

  const post = async (payload: any) => {
    setBusy(true);
    try {
      await fetch("/api/bot/auto", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    } finally {
      setBusy(false);
    }
  };

  const armLive = cfg.mode === "live";
  const liveBlocked = armLive && !data?.envEnabled;

  return (
    <div className="autobot">
      <div className="section-head">
        <h2 className="display">Autonomous Mode</h2>
        <span className="rule" />
        <span className="count mono">{armed ? <span className="ok">● ARMED ({mode})</span> : "disarmed"}</span>
      </div>

      <div className="autogrid">
        <div className="autopanel">
          <div className="ab-row">
            <label>Mode</label>
            <div className="seg">
              <button className={cfg.mode === "dry" ? "on" : ""} onClick={() => setCfg({ ...cfg, mode: "dry" })}>Dry-run</button>
              <button className={cfg.mode === "live" ? "on live" : ""} onClick={() => setCfg({ ...cfg, mode: "live" })}>Live $</button>
            </div>
          </div>
          <div className="ab-row"><label>Run for (min)</label><input type="number" value={cfg.minutes} min={5} max={720} onChange={(e) => setCfg({ ...cfg, minutes: +e.target.value })} /></div>
          <div className="ab-row"><label>Max / order ($)</label><input type="number" value={cfg.maxStakePerOrderUsd} min={1} max={50} onChange={(e) => setCfg({ ...cfg, maxStakePerOrderUsd: +e.target.value })} /></div>
          <div className="ab-row"><label>Max total ($)</label><input type="number" value={cfg.maxTotalSpendUsd} min={1} max={200} onChange={(e) => setCfg({ ...cfg, maxTotalSpendUsd: +e.target.value })} /></div>
          <div className="ab-row"><label>Max positions</label><input type="number" value={cfg.maxNewPositions} min={1} max={20} onChange={(e) => setCfg({ ...cfg, maxNewPositions: +e.target.value })} /></div>
          <div className="ab-row"><label>Min edge (pts)</label><input type="number" value={cfg.minEdgePts} min={2} max={30} onChange={(e) => setCfg({ ...cfg, minEdgePts: +e.target.value })} /></div>

          {liveBlocked && (
            <div className="ab-block mono">
              Live trading is gated off. To allow it, set <code>BOT_AUTONOMOUS_ENABLED=true</code> in <code>.env.local</code> and restart. Dry-run works without it.
            </div>
          )}

          {!armed ? (
            <button className="armbtn display" disabled={busy} onClick={() => post({ action: "arm", ...cfg })}>
              Arm {cfg.mode === "live" ? "LIVE" : "Dry-run"} →
            </button>
          ) : (
            <button className="disarmbtn display" disabled={busy} onClick={() => post({ action: "disarm" })}>
              ■ KILL SWITCH — disarm now
            </button>
          )}
        </div>

        <div className="autopanel status">
          {armed ? (
            <>
              <div className="ab-stat"><span>Window</span><b className="mono">{fmtCountdown(data.state.armedUntil)}</b></div>
              <div className="ab-stat"><span>Spent this session</span><b className="mono">${data.state.spentThisSessionUsd.toFixed(2)} / ${data.state.maxTotalSpendUsd}</b></div>
              <div className="ab-stat"><span>Positions opened</span><b className="mono">{data.state.placedTickers.length} / {data.state.maxNewPositions}</b></div>
              <div className="ab-stat"><span>Last tick</span><b className="mono">{data.state.lastResult ?? "—"}</b></div>
              {mode === "live" && <div className="ab-warn mono">⚠ Placing REAL orders within caps. Kill switch stops instantly.</div>}
              {mode === "dry" && <div className="ab-ok mono">Dry-run: simulating only, no real orders.</div>}
            </>
          ) : (
            <div className="dimnote mono">
              Arm the bot to auto-evaluate pre-match, liquid edges and place ¼-Kelly orders within your caps.
              Three gates protect live money: this UI arming (auto-expires), the env flag, and Live mode.
              Always test in Dry-run first.
            </div>
          )}
        </div>
      </div>

      {data?.log?.length > 0 && (
        <div className="suggest-table" style={{ marginTop: 14 }}>
          <div className="srow shead mono"><span>Auto event</span><span>when</span><span>size</span><span>mode</span><span>status</span><span /></div>
          {data.log.map((l: any, i: number) => (
            <div className="srow mono" key={i}>
              <span className="lbl">{l.event === "arm" ? "▸ armed" : l.event === "disarm" ? "■ disarmed" : `${l.legLabel ?? ""} ${l.matchLabel ?? ""}`}</span>
              <span>{new Date(l.at).toLocaleTimeString()}</span>
              <span>{l.contracts ? `${l.contracts}×${l.priceCents}¢` : l.minutes ? `${l.minutes}m` : ""}</span>
              <span className={l.mode === "live" ? "warn" : ""}>{l.mode ?? l.reason ?? ""}</span>
              <span className="dimnote">{l.status ?? l.event ?? ""}{l.error ? ` — ${l.error}` : ""}</span>
              <span />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
