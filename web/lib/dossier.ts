import fs from "node:fs";
import path from "node:path";

const DIR = path.resolve(process.cwd(), "data", "dossiers");

export type MatchLogEntry = {
  date: string; // YYYY-MM-DD
  opp: string;
  comp: string; // "WCQ", "friendly", "AFCON", etc.
  venue: "H" | "A" | "N";
  formation: string | null; // e.g. "4-3-3"
  gf: number;
  ga: number;
  result: "W" | "D" | "L";
};

export type FormationRecord = {
  formation: string;
  p: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
};

export type KeyPlayer = { name: string; role: string; note?: string };

export type Dossier = {
  abbr: string;
  name: string;
  asOf: string;
  coach: string | null;
  primaryFormation: string | null;
  style: string[];
  strengths: string[];
  weaknesses: string[];
  keyPlayers: KeyPlayer[];
  matchLog: MatchLogEntry[]; // most-recent first, last ~12 months
  formationRecord: FormationRecord[]; // computed from matchLog (+ any researched)
  sources?: string[];
  confidence?: "high" | "medium" | "low";
};

/** Compute W-D-L-GF-GA per formation from the match log. */
export function computeFormationRecord(log: MatchLogEntry[]): FormationRecord[] {
  const by = new Map<string, FormationRecord>();
  for (const m of log) {
    const key = m.formation || "unknown";
    if (!by.has(key)) by.set(key, { formation: key, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0 });
    const r = by.get(key)!;
    r.p++;
    r.gf += m.gf;
    r.ga += m.ga;
    if (m.result === "W") r.w++;
    else if (m.result === "D") r.d++;
    else r.l++;
  }
  return [...by.values()].filter((r) => r.formation !== "unknown").sort((a, b) => b.p - a.p);
}

export function recentForm(log: MatchLogEntry[], n = 6): MatchLogEntry[] {
  return log.slice(0, n);
}

export function loadDossier(abbr: string): Dossier | null {
  if (!/^[A-Z]{3}$/.test(abbr)) return null;
  const file = path.join(DIR, `${abbr}.json`);
  if (!fs.existsSync(file)) return null;
  try {
    const d = JSON.parse(fs.readFileSync(file, "utf8")) as Dossier;
    // Always recompute formation record so it stays consistent with the log.
    if (d.matchLog?.length && (!d.formationRecord || d.formationRecord.length === 0)) {
      d.formationRecord = computeFormationRecord(d.matchLog);
    }
    return d;
  } catch {
    return null;
  }
}
