import type { Fixture } from "./fifa";

export type StandingRow = {
  abbr: string;
  name: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  pts: number;
  live: boolean;
};

export function computeStandings(fixtures: Fixture[]): Map<string, StandingRow[]> {
  const groups = new Map<string, Map<string, StandingRow>>();

  for (const fx of fixtures) {
    if (!fx.group || !fx.home || !fx.away) continue;
    if (!groups.has(fx.group)) groups.set(fx.group, new Map());
    const g = groups.get(fx.group)!;
    for (const t of [fx.home, fx.away]) {
      if (!g.has(t.abbr)) {
        g.set(t.abbr, {
          abbr: t.abbr, name: t.name, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, pts: 0, live: false,
        });
      }
    }
    const counts = fx.status === 0 || fx.status === 3; // finished or live (live = provisional)
    if (!counts || fx.home.score == null || fx.away.score == null) continue;
    const h = g.get(fx.home.abbr)!;
    const a = g.get(fx.away.abbr)!;
    const live = fx.status === 3;
    h.played++; a.played++;
    h.gf += fx.home.score; h.ga += fx.away.score;
    a.gf += fx.away.score; a.ga += fx.home.score;
    if (fx.home.score > fx.away.score) { h.won++; a.lost++; h.pts += 3; }
    else if (fx.home.score < fx.away.score) { a.won++; h.lost++; a.pts += 3; }
    else { h.drawn++; a.drawn++; h.pts++; a.pts++; }
    if (live) { h.live = true; a.live = true; }
  }

  const out = new Map<string, StandingRow[]>();
  for (const [name, g] of [...groups.entries()].sort()) {
    out.set(
      name,
      [...g.values()].sort(
        (x, y) => y.pts - x.pts || y.gf - y.ga - (x.gf - x.ga) || y.gf - x.gf || x.name.localeCompare(y.name)
      )
    );
  }
  return out;
}
