import ratings from "@/data/ratings.json";

export type Prediction = {
  pHome: number;
  pDraw: number;
  pAway: number;
  lambdaHome: number;
  lambdaAway: number;
  topScores: { h: number; a: number; p: number }[];
  /** 6x6 grid: P(home goals i, away goals j), index 5 = "5 or more". */
  scoreGrid: number[][];
  eloHome: number;
  eloAway: number;
};

const MAX_GOALS = 8;

function poissonPmf(lambda: number, k: number): number {
  let logp = -lambda + k * Math.log(lambda);
  for (let i = 2; i <= k; i++) logp -= Math.log(i);
  return Math.exp(logp);
}

export function teamRating(abbr: string): { elo: number; hostBonus: number; name: string } | null {
  const t = (ratings.teams as Record<string, { name: string; elo: number; hostBonus?: number }>)[abbr];
  if (!t) return null;
  return { elo: t.elo, hostBonus: t.hostBonus ?? 0, name: t.name };
}

/**
 * Elo-driven double-Poisson. Rating gap sets each side's share of an
 * expected-total-goals budget; the score matrix gives 90-minute W/D/L.
 */
export function predict(
  homeAbbr: string,
  awayAbbr: string,
  venueCountry?: string | null
): Prediction | null {
  const home = teamRating(homeAbbr);
  const away = teamRating(awayAbbr);
  if (!home || !away) return null;

  const slope = (ratings as any).eloSlope ?? 450;
  const total = (ratings as any).totalGoalsBase ?? 2.45;
  const rho = (ratings as any).dcRho ?? 0.08;

  // Host bonus applies only when that host actually plays in its own country.
  // When venue is unknown, keep the bonus (preserves group-stage behavior).
  const hb = (abbr: string, t: { hostBonus: number }) =>
    venueCountry == null || abbr === venueCountry ? t.hostBonus : 0;
  const eloHome = home.elo + hb(homeAbbr, home);
  const eloAway = away.elo + hb(awayAbbr, away);

  const diff = eloHome - eloAway;
  const homeShare = 1 / (1 + Math.pow(10, -diff / slope));
  const lambdaHome = Math.max(0.15, total * homeShare);
  const lambdaAway = Math.max(0.15, total * (1 - homeShare));

  // Dixon-Coles low-score dependence: independence underprices 0-0 and 1-1.
  const tau = (h: number, a: number) =>
    h === 0 && a === 0 ? 1 + lambdaHome * lambdaAway * rho
    : h === 0 && a === 1 ? 1 - lambdaHome * rho
    : h === 1 && a === 0 ? 1 - lambdaAway * rho
    : h === 1 && a === 1 ? 1 - rho
    : 1;

  let pHome = 0;
  let pDraw = 0;
  let pAway = 0;
  const scores: { h: number; a: number; p: number }[] = [];
  for (let h = 0; h <= MAX_GOALS; h++) {
    const ph = poissonPmf(lambdaHome, h);
    for (let a = 0; a <= MAX_GOALS; a++) {
      const p = ph * poissonPmf(lambdaAway, a) * Math.max(1e-6, tau(h, a));
      if (h > a) pHome += p;
      else if (h === a) pDraw += p;
      else pAway += p;
      scores.push({ h, a, p });
    }
  }
  // Normalize the truncated, tau-weighted grid so W/D/L sums to 1.
  const mass = pHome + pDraw + pAway;
  scores.sort((x, y) => y.p - x.p);

  // Collapse the full grid into 0..4 plus a "5+" bucket per axis.
  const grid: number[][] = Array.from({ length: 6 }, () => Array(6).fill(0));
  for (const s of scores) {
    grid[Math.min(s.h, 5)][Math.min(s.a, 5)] += s.p / mass;
  }

  return {
    pHome: pHome / mass,
    pDraw: pDraw / mass,
    pAway: pAway / mass,
    lambdaHome,
    lambdaAway,
    topScores: scores.slice(0, 5).map((s) => ({ ...s, p: s.p / mass })),
    scoreGrid: grid,
    eloHome,
    eloAway,
  };
}

/** Edge in probability points (positive = model says market leg is cheap). */
export function edgePts(modelProb: number, marketCents: number | null): number | null {
  if (marketCents == null) return null;
  return Math.round((modelProb * 100 - marketCents) * 10) / 10;
}
