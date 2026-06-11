"use client";

const LIME = "#b6ff2e";
const CHERRY = "#ff3355";

function FormDots({ recent }: { recent: any[] }) {
  return (
    <div className="formdots">
      {recent
        .slice()
        .reverse()
        .map((m, i) => (
          <span key={i} className={`fd fd-${m.result}`} title={`${m.result} ${m.gf}-${m.ga} vs ${m.opp} (${m.comp})`}>
            {m.result}
          </span>
        ))}
    </div>
  );
}

function FormationBars({ records, color }: { records: any[]; color: string }) {
  if (!records?.length) return <p className="dimnote mono">No formation data.</p>;
  return (
    <div className="formrecs">
      {records.map((r) => {
        const winPct = r.p > 0 ? Math.round((r.w / r.p) * 100) : 0;
        const ptsPct = r.p > 0 ? Math.round(((r.w * 3 + r.d) / (r.p * 3)) * 100) : 0;
        return (
          <div className="formrec" key={r.formation}>
            <div className="formrec-head mono">
              <b>{r.formation}</b>
              <span className="dimnote">
                {r.p}P · {r.w}W {r.d}D {r.l}L · {r.gf}-{r.ga} · <b style={{ color }}>{winPct}% W</b>
              </span>
            </div>
            <div className="formrec-track">
              <div className="formrec-w" style={{ width: `${(r.w / r.p) * 100}%`, background: color }} />
              <div className="formrec-d" style={{ width: `${(r.d / r.p) * 100}%` }} />
              <div className="formrec-l" style={{ width: `${(r.l / r.p) * 100}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function TeamDossier({ d, color, side }: { d: any; color: string; side: string }) {
  if (!d)
    return (
      <div className="panel dossier-missing">
        <div className="dimnote mono">
          No dossier yet for {side}. Generate via the team-dossier workflow.
        </div>
      </div>
    );
  const gd = d.matchLog.reduce((a: number, m: any) => a + m.gf - m.ga, 0);
  return (
    <div className="panel dossier">
      <div className="dossier-top">
        <h3 className="display" style={{ color }}>{d.name}</h3>
        <span className="mono dimnote">{d.coach ? `${d.coach} · ` : ""}{d.primaryFormation ?? ""}</span>
      </div>

      <div className="dossier-form">
        <span className="dlabel">Last 6</span>
        <FormDots recent={d.recent} />
        <span className="mono dimnote">
          {d.wdl.W ?? 0}W {d.wdl.D ?? 0}D {d.wdl.L ?? 0}L · GD {gd >= 0 ? "+" : ""}{gd} ({d.matchLog.length} matches)
        </span>
      </div>

      <div className="dsection">
        <span className="dlabel">Formations &amp; win rate</span>
        <FormationBars records={d.formationRecord} color={color} />
      </div>

      {d.style?.length > 0 && (
        <div className="dsection">
          <span className="dlabel">Style</span>
          <div className="tags">{d.style.map((s: string) => <span className="tagchip" key={s}>{s}</span>)}</div>
        </div>
      )}

      <div className="dcols">
        <div>
          <span className="dlabel" style={{ color: LIME }}>Strengths</span>
          <ul className="dlist">{(d.strengths ?? []).map((s: string, i: number) => <li key={i}>{s}</li>)}</ul>
        </div>
        <div>
          <span className="dlabel" style={{ color: CHERRY }}>Weaknesses</span>
          <ul className="dlist">{(d.weaknesses ?? []).map((s: string, i: number) => <li key={i}>{s}</li>)}</ul>
        </div>
      </div>

      {d.keyPlayers?.length > 0 && (
        <div className="dsection">
          <span className="dlabel">Key players</span>
          <div className="players">
            {d.keyPlayers.map((p: any) => (
              <div className="player" key={p.name}>
                <b>{p.name}</b> <span className="dimnote">{p.role}</span>
                {p.note && <div className="dimnote pnote">{p.note}</div>}
              </div>
            ))}
          </div>
        </div>
      )}

      <details className="dlog">
        <summary className="mono">Match log ({d.matchLog.length})</summary>
        <table className="logtable mono">
          <tbody>
            {d.matchLog.map((m: any, i: number) => (
              <tr key={i} className={`log-${m.result}`}>
                <td>{m.date?.slice(5)}</td>
                <td>{m.venue}</td>
                <td className="opp">{m.opp}</td>
                <td>{m.formation ?? "—"}</td>
                <td className="sc">{m.gf}-{m.ga}</td>
                <td className="res">{m.result}</td>
                <td className="comp dimnote">{m.comp}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
      {d.confidence && <div className="dimnote mono dconf">dossier confidence: {d.confidence}{d.asOf ? ` · as of ${d.asOf}` : ""}</div>}
    </div>
  );
}

/** Coach's matchup synthesis from the two dossiers + model. */
function CoachVerdict({ home, away, model, summary }: any) {
  if (!home && !away) return null;
  const bestForm = (d: any) =>
    d?.formationRecord?.slice().sort((a: any, b: any) => b.w / (b.p || 1) - a.w / (a.p || 1))[0];
  const hf = bestForm(home), af = bestForm(away);
  const lines: string[] = [];
  if (home && away) {
    lines.push(
      `${home.name} most often line up ${home.primaryFormation ?? "—"}; ${away.name} ${away.primaryFormation ?? "—"}.`
    );
    if (hf) lines.push(`${home.name}'s best record is in ${hf.formation} (${hf.w}W-${hf.d}D-${hf.l}L).`);
    if (af) lines.push(`${away.name}'s best record is in ${af.formation} (${af.w}W-${af.d}D-${af.l}L).`);
  }
  return (
    <div className="panel verdict">
      <h3 className="display">Coach's Read <span className="tag mono">matchup synthesis</span></h3>
      <ul className="dlist">
        {lines.map((l, i) => <li key={i}>{l}</li>)}
      </ul>
      {model && (
        <p className="mono verdict-model">
          Model after both profiles: <b style={{ color: LIME }}>{summary.home?.abbr} {(model.pHome * 100).toFixed(0)}%</b> · draw {(model.pDraw * 100).toFixed(0)}% · <b style={{ color: CHERRY }}>{summary.away?.abbr} {(model.pAway * 100).toFixed(0)}%</b>. Expected goals {model.lambdaHome.toFixed(1)}–{model.lambdaAway.toFixed(1)}.
        </p>
      )}
    </div>
  );
}

export default function CoachAnalysis({ dossiers, model, summary }: any) {
  if (!dossiers || (!dossiers.home && !dossiers.away)) {
    return (
      <div className="panel" style={{ marginTop: 18 }}>
        <h3 className="display">Coach&apos;s Analysis</h3>
        <p className="dimnote mono">
          No team dossiers yet. Run the <code>team-dossier</code> workflow for {summary.home?.abbr} and {summary.away?.abbr} to populate
          match history, formation win-rates, style, and key players.
        </p>
      </div>
    );
  }
  return (
    <div style={{ marginTop: 18 }}>
      <div className="section-head">
        <h2 className="display">Coach&apos;s Analysis</h2>
        <span className="rule" />
        <span className="count mono">last 12 months · formations · win-rates</span>
      </div>
      <CoachVerdict home={dossiers.home} away={dossiers.away} model={model} summary={summary} />
      <div className="cols" style={{ marginTop: 16 }}>
        <TeamDossier d={dossiers.home} color={LIME} side={summary.home?.name ?? "home"} />
        <TeamDossier d={dossiers.away} color={CHERRY} side={summary.away?.name ?? "away"} />
      </div>
    </div>
  );
}
