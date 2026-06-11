#!/usr/bin/env node
// Sanitize + write a team dossier produced by the team-dossier workflow.
// Usage: node write-dossier.mjs <path-to-workflow-result.json>
//   where the JSON is either the raw dossier object or a {result: {...}} wrapper.
// Sanitization (prevents fabricated/garbage data reaching the UI):
//   - drop any match dated AFTER asOf (researchers sometimes hallucinate the
//     upcoming fixture as a played 0-0)
//   - force result=D when gf==ga (penalty-shootout "wins" are 2-2 draws for W-D-L)
//   - sort match log most-recent-first

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DOSS = path.resolve(__dirname, "..", "web", "data", "dossiers");

function daysApart(a, b) {
  const ms = Math.abs(new Date(a).getTime() - new Date(b).getTime());
  return ms / 86_400_000;
}

function sanitize(d) {
  const asOf = d.asOf || new Date().toISOString().slice(0, 10);
  let dropped = 0,
    fixed = 0,
    deduped = 0;
  let log = (d.matchLog || [])
    .filter((m) => {
      if ((m.date || "") > asOf) {
        dropped++;
        return false;
      }
      return true;
    })
    .map((m) => {
      if (m.gf === m.ga && (m.result === "W" || m.result === "L")) {
        fixed++;
        return { ...m, result: "D" };
      }
      return m;
    })
    .sort((a, b) => (b.date || "").localeCompare(a.date || ""));

  // Dedup: same opponent + identical score within 2 days = one match logged twice.
  const kept = [];
  for (const m of log) {
    const dup = kept.find(
      (k) =>
        (k.opp || "").toLowerCase() === (m.opp || "").toLowerCase() &&
        k.gf === m.gf &&
        k.ga === m.ga &&
        daysApart(k.date, m.date) <= 2
    );
    if (dup) {
      deduped++;
      if (!dup.formation && m.formation) dup.formation = m.formation; // keep the one with a formation
      continue;
    }
    kept.push(m);
  }
  d.matchLog = kept;
  d.formationRecord = []; // recomputed app-side
  delete d.refutedCount;
  return { d, dropped, fixed, deduped };
}

function main() {
  const src = process.argv[2];
  if (!src || !fs.existsSync(src)) {
    console.error("usage: node write-dossier.mjs <workflow-result.json>");
    process.exit(1);
  }
  let raw = JSON.parse(fs.readFileSync(src, "utf8"));
  const dossier = raw.result ?? raw;
  if (dossier.error || !dossier.abbr) {
    console.error("not a valid dossier:", dossier.error ?? "missing abbr");
    process.exit(1);
  }
  const { d, dropped, fixed, deduped } = sanitize(dossier);
  fs.mkdirSync(DOSS, { recursive: true });
  const out = path.join(DOSS, `${d.abbr}.json`);
  fs.writeFileSync(out, JSON.stringify(d, null, 2));
  console.log(`wrote ${d.abbr}.json — ${d.matchLog.length} matches (dropped ${dropped} future, fixed ${fixed} draws, deduped ${deduped})`);
}

main();
