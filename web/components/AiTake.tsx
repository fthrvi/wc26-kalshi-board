"use client";

import { useState } from "react";

export default function AiTake({ matchId }: { matchId: string }) {
  const [text, setText] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await fetch(`/api/ai/insight/${matchId}`, { method: "POST" });
      const d = await r.json();
      if (d.ok) setText(d.text);
      else setErr(d.error);
    } catch (e: any) {
      setErr(e?.message ?? "failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="panel" style={{ marginTop: 18 }}>
      <h3 className="display">AI Take <span className="tag mono">your Anthropic key</span></h3>
      {!text && !err && (
        <p className="dimnote mono">
          Generate a one-shot AI analysis from the model, live prices, and dossiers. Uses your own key
          (Settings → AI model key); one call per click.
        </p>
      )}
      {err && <div className="errbox mono" style={{ margin: "8px 0" }}>{err}</div>}
      {text && <div className="ai-text">{text}</div>}
      <button className="armbtn display" style={{ width: "auto", padding: "10px 22px", marginTop: 10 }} disabled={busy} onClick={run}>
        {busy ? "Thinking…" : text ? "Regenerate" : "Generate AI take"}
      </button>
    </div>
  );
}
