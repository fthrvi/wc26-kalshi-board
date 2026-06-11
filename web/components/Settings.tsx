"use client";

import { useEffect, useState } from "react";

type Status = Record<string, { configured: boolean; preview: string | null }>;

export default function Settings() {
  const [status, setStatus] = useState<Status | null>(null);
  const [form, setForm] = useState({ kalshiKeyId: "", kalshiPrivateKey: "", anthropicApiKey: "", anthropicModel: "" });
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = () => fetch("/api/settings").then((r) => r.json()).then((d) => setStatus(d.status));
  useEffect(() => { load(); }, []);

  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch("/api/settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
      const d = await r.json();
      if (d.ok) {
        setStatus(d.status);
        setForm({ kalshiKeyId: "", kalshiPrivateKey: "", anthropicApiKey: "", anthropicModel: "" });
        setMsg("Saved. Keys are stored locally on this machine only.");
      } else setMsg(`Error: ${d.error}`);
    } finally {
      setBusy(false);
    }
  };

  const clearAll = async () => {
    if (!window.confirm("Clear all stored keys from this machine? (Env-var keys are unaffected.)")) return;
    const r = await fetch("/api/settings", { method: "DELETE" });
    const d = await r.json();
    setStatus(d.status);
    setMsg("Cleared.");
  };

  const Badge = ({ k }: { k: string }) =>
    status?.[k]?.configured ? (
      <span className="cfg-ok mono">● configured · {status[k].preview}</span>
    ) : (
      <span className="cfg-no mono">not set</span>
    );

  return (
    <main>
      <div className="section-head">
        <h2 className="display">Settings · Keys</h2>
        <span className="rule" />
      </div>

      <div className="calib-note mono" style={{ borderColor: "var(--lime)" }}>
        🔒 <b>These keys stay on this machine.</b> They are written to a gitignored file on the server
        running this app and used only server-side — never stored in your browser, never sent anywhere
        but Kalshi/Anthropic. For a <b>public/hosted</b> deployment, leave the trading key blank: the
        board, model, dossiers and reports all work read-only without any key. Add a Kalshi key only on
        an instance <b>you</b> run, to enable your bankroll, positions, and trading.
      </div>

      {msg && <div className="errbox mono" style={{ borderColor: "var(--lime)", color: "var(--lime)" }}>{msg}</div>}

      <div className="setgrid">
        <div className="setcard">
          <h3 className="display">Kalshi <span className="tag">trading + account</span></h3>
          <div className="setrow"><label>API Key ID</label><Badge k="kalshiKeyId" /></div>
          <input className="mono" placeholder="paste key ID (UUID)" value={form.kalshiKeyId} onChange={(e) => setForm({ ...form, kalshiKeyId: e.target.value })} />
          <div className="setrow"><label>Private Key (PEM)</label><Badge k="kalshiPrivateKey" /></div>
          <textarea className="mono" rows={5} placeholder={"-----BEGIN PRIVATE KEY-----\n…\n-----END PRIVATE KEY-----"} value={form.kalshiPrivateKey} onChange={(e) => setForm({ ...form, kalshiPrivateKey: e.target.value })} />
          <p className="dimnote mono">Get both at kalshi.com → Settings → API. The private key is validated before saving and stored at <code>data/secrets.local.json</code> (gitignored).</p>
        </div>

        <div className="setcard">
          <h3 className="display">AI Model <span className="tag">in-app insights</span></h3>
          <div className="setrow"><label>Anthropic API Key</label><Badge k="anthropicApiKey" /></div>
          <input className="mono" placeholder="sk-ant-…" value={form.anthropicApiKey} onChange={(e) => setForm({ ...form, anthropicApiKey: e.target.value })} />
          <div className="setrow"><label>Model</label><Badge k="anthropicModel" /></div>
          <input className="mono" placeholder="claude-opus-4-8 (default)" value={form.anthropicModel} onChange={(e) => setForm({ ...form, anthropicModel: e.target.value })} />
          <p className="dimnote mono">Powers the “AI take” button on each match page (one call per click, billed to your key). The deep multi-agent reports are generated separately, not from this key.</p>
        </div>
      </div>

      <div style={{ display: "flex", gap: 12, marginTop: 18 }}>
        <button className="armbtn display" style={{ width: "auto", padding: "12px 28px" }} disabled={busy} onClick={save}>
          {busy ? "Saving…" : "Save keys"}
        </button>
        <button className="disarmbtn display" style={{ width: "auto", padding: "12px 28px", background: "transparent", color: "var(--cherry)", border: "1px solid var(--cherry)" }} onClick={clearAll}>
          Clear all
        </button>
      </div>
    </main>
  );
}
