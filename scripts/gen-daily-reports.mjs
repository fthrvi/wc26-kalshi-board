#!/usr/bin/env node
// Data-driven pre-match report generator. Runs locally, no LLM/agents, no rate
// limits. Pulls tomorrow's fixtures + live model + Kalshi prices from the running
// app and writes a structured baseline report per match into ../reports/.
//
// Usage: node gen-daily-reports.mjs [YYYY-MM-DD]   (default: tomorrow, local time)
// The deep verified workflow (workflows/match-report.js) is the premium upgrade
// for marquee matches; this guarantees every match has a solid report a day out.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPORTS = path.resolve(__dirname, "..", "reports");
const BASE = process.env.WC26_BASE ?? "http://localhost:3210";

function targetDay(arg) {
  if (arg && /^\d{4}-\d{2}-\d{2}$/.test(arg)) return arg;
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
}

function noVig(legs) {
  // Convert each leg's cents to implied prob, then strip the overround.
  const raw = legs.map((l) => (l.cents != null ? l.cents / 100 : null));
  const sum = raw.reduce((a, b) => a + (b ?? 0), 0);
  if (sum <= 0) return legs.map(() => null);
  return raw.map((r) => (r == null ? null : Math.round((r / sum) * 1000) / 10));
}

function fmtPct(x) {
  return x == null ? "—" : `${x}%`;
}

function buildReport(m, day) {
  const H = m.home.name, A = m.away.name;
  const model = m.model;
  const legs = m.market?.legs ?? [];
  const nv = noVig(legs);
  const kickoff = new Date(m.utcDate).toLocaleString("en-US", {
    weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short",
  });

  const top = (model?.topScores ?? [])
    .map((s) => `${s.h}-${s.a} (${(s.p * 100).toFixed(0)}%)`)
    .join(", ");

  // Edge table rows
  const rows = legs.map((l, i) => {
    const edge = l.edgePts;
    const flag = edge == null ? "" : edge >= 4 ? " ⬆ value?" : edge <= -4 ? " ⬇ rich" : "";
    return `| ${l.label} | ${fmtPct(l.modelPct)} | ${l.cents != null ? l.cents + "¢" : "—"} | ${fmtPct(nv[i])} | ${edge == null ? "—" : (edge > 0 ? "+" : "") + edge}${flag} | ${l.volume ?? "—"} |`;
  }).join("\n");

  const lean = model
    ? model.lambdaHome + model.lambdaAway < 2.4
      ? "Lean **Under 2.5** — model expects a low-event game."
      : "No strong total lean."
    : "";

  return `# ${H} vs ${A}
**FIFA World Cup 2026 · ${m.group ?? m.stage} · ${m.venue ?? ""}${m.city ? ", " + m.city : ""}**
Kickoff: ${kickoff}
Kalshi event: \`${m.market?.eventTicker ?? "(unlisted)"}\`

*Auto-generated baseline report (data-driven), ${day}. Numbers are live model + Kalshi at generation time. A deeper verified research pass can be run for this match via the match-report workflow.*

---

## Model (Elo → double-Poisson)

- **${H} win: ${fmtPct(model ? Math.round(model.pHome * 1000) / 10 : null)}**
- **Draw: ${fmtPct(model ? Math.round(model.pDraw * 1000) / 10 : null)}**
- **${A} win: ${fmtPct(model ? Math.round(model.pAway * 1000) / 10 : null)}**
- Expected goals: ${model ? model.lambdaHome.toFixed(2) : "—"} – ${model ? model.lambdaAway.toFixed(2) : "—"}
- Most likely scorelines: ${top || "—"}
- ${lean}

## Market vs model

| Outcome | Model | Kalshi | No-vig implied | Edge (pts) | Volume |
|---|---|---|---|---|---|
${rows || "| (no market listed yet) | | | | | |"}

*Edge = model% − Kalshi mid (cents). Positive = model thinks the leg is cheap. ⬆/⬇ flag ≥4-point gaps. Treat large edges on thin volume as model noise, not signal.*

## Read

This is the automated baseline. The model runs on Elo seeds in \`data/ratings.json\`; it is **not** a substitute for match-specific research (form, injuries, lineups, motivation). Where the edge is small and volume is deep, the market is efficient — no bet. Where a real edge survives a verified research pass, size at quarter-Kelly.

## Caveats
Auto-generated from live data; no human research behind the qualitative read. Confirm lineups and team news before kickoff. Draft for review — not a recommendation to wager.
`;
}

async function main() {
  const day = targetDay(process.argv[2]);
  const res = await fetch(`${BASE}/api/board`).catch((e) => {
    console.error(`Cannot reach ${BASE}/api/board — is the app running? (${e.message})`);
    process.exit(1);
  });
  const board = await res.json();
  const matches = board.matches.filter(
    (m) => m.home && m.away && m.utcDate.slice(0, 10) === day && m.status === 1
  );
  if (matches.length === 0) {
    console.log(`No scheduled matches with confirmed teams on ${day}.`);
    return;
  }
  fs.mkdirSync(REPORTS, { recursive: true });
  let written = 0, skipped = 0;
  for (const m of matches) {
    const slug = `${day}-${m.home.abbr}-${m.away.abbr}`;
    const file = path.join(REPORTS, `${slug}.md`);
    if (fs.existsSync(file)) {
      // Don't clobber a deep verified report; only refresh auto-generated ones.
      const existing = fs.readFileSync(file, "utf8");
      if (!existing.includes("Auto-generated baseline report")) {
        console.log(`skip ${slug} (verified report exists)`);
        skipped++;
        continue;
      }
    }
    fs.writeFileSync(file, buildReport(m, day));
    console.log(`wrote ${slug}.md`);
    written++;
  }

  // Report coach-dossier coverage for next-day teams; list any missing so a
  // Claude session can batch-generate them via the team-dossier workflow.
  const dossierDir = path.resolve(__dirname, "..", "web", "data", "dossiers");
  const teams = [...new Map(
    matches.flatMap((m) => [
      [m.home.abbr, m.home.name],
      [m.away.abbr, m.away.name],
    ])
  ).entries()].map(([abbr, name]) => ({ abbr, name }));
  const missing = teams.filter((t) => !fs.existsSync(path.join(dossierDir, `${t.abbr}.json`)));
  if (missing.length) {
    const todo = path.join(REPORTS, ".dossiers-needed.json");
    fs.writeFileSync(todo, JSON.stringify({ day, missing }, null, 2));
    console.log(`Dossiers MISSING for ${day}: ${missing.map((t) => t.abbr).join(", ")} → ${todo}`);
  } else if (teams.length) {
    console.log(`All ${teams.length} teams for ${day} have dossiers.`);
  }

  console.log(`Done: ${written} written, ${skipped} skipped, for ${day}.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
