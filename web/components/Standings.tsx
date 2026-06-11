"use client";

import { usePoll } from "./usePoll";

function GroupTable({ name, rows }: { name: string; rows: any[] }) {
  return (
    <div className="grouptable">
      <div className="gt-head display">{name}</div>
      <div className="gt-row gt-labels mono">
        <span>#</span><span className="tm">Team</span><span>P</span><span>W</span><span>D</span><span>L</span><span>GD</span><span>Pts</span>
      </div>
      {rows.map((r, i) => (
        <div className={`gt-row mono ${i < 2 ? "qualify" : ""}`} key={r.abbr}>
          <span>{i + 1}</span>
          <span className="tm">
            {r.name}
            {r.live && <span className="dot livedot" />}
          </span>
          <span>{r.played}</span>
          <span>{r.won}</span>
          <span>{r.drawn}</span>
          <span>{r.lost}</span>
          <span>{r.gf - r.ga > 0 ? "+" : ""}{r.gf - r.ga}</span>
          <span className="pts">{r.pts}</span>
        </div>
      ))}
    </div>
  );
}

export default function Standings() {
  const { data, error } = usePoll<any>("/api/standings", 30_000);
  if (error && !data) return <div className="errbox mono">Standings unavailable: {error}</div>;
  if (!data) return <div className="loading display">Building the tables…</div>;
  return (
    <main>
      <div className="section-head">
        <h2 className="display">Group Standings</h2>
        <span className="rule" />
        <span className="count mono">top 2 + best thirds advance · live results provisional</span>
      </div>
      <div className="groups-grid">
        {data.groups.map((g: any) => (
          <GroupTable key={g.name} name={g.name} rows={g.rows} />
        ))}
      </div>
    </main>
  );
}
