export const meta = {
  name: 'wc26-team-dossier',
  description: 'Research a verified coaching dossier for one national team (last ~12 months)',
  phases: [
    { title: 'Research', detail: 'matches, formations, tactics, players' },
    { title: 'Verify', detail: 'adversarial check of the match log + formations' },
    { title: 'Assemble', detail: 'structured dossier JSON' },
  ],
}

// args (JSON string): { abbr, name, asOf }
let A = args
if (typeof A === 'string') { try { A = JSON.parse(A) } catch { A = {} } }
A = A || {}
if (!A.abbr || !A.name) return { error: 'missing abbr/name', got: A }

const TEAM = A.name
const ASOF = A.asOf || '2026-06-11'

const MATCHLOG = {
  type: 'object',
  required: ['matchLog'],
  properties: {
    matchLog: {
      type: 'array',
      description: 'Every senior international match in roughly the last 12 months, most recent first',
      items: {
        type: 'object',
        required: ['date', 'opp', 'comp', 'venue', 'gf', 'ga', 'result'],
        properties: {
          date: { type: 'string', description: 'YYYY-MM-DD' },
          opp: { type: 'string' },
          comp: { type: 'string', description: 'friendly, WCQ, AFCON, Nations League, playoff, etc.' },
          venue: { type: 'string', enum: ['H', 'A', 'N'] },
          formation: { type: ['string', 'null'], description: 'e.g. 4-3-3, 3-4-3, or null if unknown' },
          gf: { type: 'integer' },
          ga: { type: 'integer' },
          result: { type: 'string', enum: ['W', 'D', 'L'] },
        },
      },
    },
  },
}

const PROFILE = {
  type: 'object',
  required: ['coach', 'primaryFormation', 'style', 'strengths', 'weaknesses', 'keyPlayers'],
  properties: {
    coach: { type: ['string', 'null'] },
    primaryFormation: { type: ['string', 'null'] },
    style: { type: 'array', items: { type: 'string' }, description: '3-6 short tactical descriptors' },
    strengths: { type: 'array', items: { type: 'string' } },
    weaknesses: { type: 'array', items: { type: 'string' } },
    keyPlayers: {
      type: 'array',
      items: {
        type: 'object',
        required: ['name', 'role'],
        properties: { name: { type: 'string' }, role: { type: 'string' }, note: { type: 'string' } },
      },
    },
  },
}

const VERDICT = {
  type: 'object',
  required: ['verdict'],
  properties: { verdict: { type: 'string', enum: ['confirmed', 'refuted', 'unverifiable'] }, note: { type: 'string' } },
}

phase('Research')
// Two independent researchers for the match log (recency-critical) + one profile pass.
const [logA, logB, profile] = await parallel([
  () => agent(`List EVERY senior men's international match played by ${TEAM} in roughly the last 12 months (since ~mid-2025), most recent first. For each: date, opponent, competition, home/away/neutral, the FORMATION ${TEAM} lined up in if reported (else null), goals for, goals against, and result. Use web search; prefer match reports and stats sites. Be exhaustive and accurate on scores and dates.`,
    { label: 'matchlog-A', phase: 'Research', schema: MATCHLOG, agentType: 'Explore' }),
  () => agent(`Compile ${TEAM}'s senior international results over approximately the last 12 months (since mid-2025), most recent first: date, opponent, competition, venue (H/A/N), lineup formation if known (else null), score (gf-ga), result. Search independently and be precise on scorelines.`,
    { label: 'matchlog-B', phase: 'Research', schema: MATCHLOG, agentType: 'Explore' }),
  () => agent(`Profile ${TEAM}'s current senior side (as of ${ASOF}): head coach, primary formation, tactical style (press height, build-up, transition, set-piece threat), top 3-6 strengths, top weaknesses, and 4-6 key players with roles. Use web search. Concrete and current.`,
    { label: 'profile', phase: 'Research', schema: PROFILE, agentType: 'Explore' }),
])

// Merge the two match logs: dedupe by (date+opp), prefer entries that carry a formation.
const merged = new Map()
for (const e of [...(logA?.matchLog || []), ...(logB?.matchLog || [])]) {
  const key = `${e.date}|${(e.opp || '').toLowerCase()}`
  const prev = merged.get(key)
  if (!prev || (!prev.formation && e.formation)) merged.set(key, e)
}
log(`${merged.size} unique matches merged from two researchers`)

phase('Verify')
// Verify the most recent 6 results (most decision-relevant) adversarially.
const checks = await parallel(
  [...merged.values()].sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 6).map((e) => () =>
    agent(`Fact-check: ${TEAM} ${e.result === 'W' ? 'beat' : e.result === 'L' ? 'lost to' : 'drew with'} ${e.opp} ${e.gf}-${e.ga} (${e.comp}) on or around ${e.date}. Is this scoreline+result correct? Search the web. confirmed/refuted/unverifiable; default unverifiable if unsure.`,
      { label: `verify:${e.opp}`, phase: 'Verify', schema: VERDICT, agentType: 'Explore' })
      .then((v) => ({ e, v }))
  )
)
const refutedKeys = new Set(checks.filter((c) => c && c.v.verdict === 'refuted').map((c) => `${c.e.date}|${(c.e.opp || '').toLowerCase()}`))
const verifiedLog = [...merged.values()]
  .filter((e) => !refutedKeys.has(`${e.date}|${(e.opp || '').toLowerCase()}`))
  .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
  .slice(0, 18)

phase('Assemble')
return {
  abbr: A.abbr,
  name: A.name,
  asOf: ASOF,
  coach: profile?.coach ?? null,
  primaryFormation: profile?.primaryFormation ?? null,
  style: profile?.style ?? [],
  strengths: profile?.strengths ?? [],
  weaknesses: profile?.weaknesses ?? [],
  keyPlayers: profile?.keyPlayers ?? [],
  matchLog: verifiedLog,
  formationRecord: [], // computed app-side from matchLog
  confidence: verifiedLog.length >= 6 ? 'medium' : 'low',
  refutedCount: refutedKeys.size,
}
