import Link from "next/link";
import { listReports } from "@/lib/reports";

export const dynamic = "force-dynamic";

export default function ReportsPage() {
  const reports = listReports();
  return (
    <main>
      <div className="section-head">
        <h2 className="display">Analyst Reports</h2>
        <span className="rule" />
        <span className="count mono">{reports.length}</span>
      </div>
      {reports.length === 0 && (
        <p style={{ color: "var(--chalk-dim)" }}>
          No reports yet. Drop markdown files into <code className="mono">kalshi-worldcup/reports/</code>.
        </p>
      )}
      <div className="grid">
        {reports.map((r) => (
          <Link key={r.slug} href={`/reports/${r.slug}`} className="slip">
            <div className="slip-top">
              <span>{r.date ?? "report"}</span>
              <span className="mono">{r.abbrs.join(" v ")}</span>
            </div>
            <div className="slip-teams">
              <span className="team-name display" style={{ fontSize: 19, gridColumn: "1 / -1" }}>
                {r.title}
              </span>
            </div>
            <div className="slip-foot">
              <span>open ▸</span>
            </div>
          </Link>
        ))}
      </div>
    </main>
  );
}
