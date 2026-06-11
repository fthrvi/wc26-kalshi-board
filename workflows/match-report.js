export const meta = {
  name: 'wc26-match-report',
  description: 'Generate a verified pre-match betting analyst report for one World Cup 2026 match',
  phases: [
    { title: 'Research', detail: '5 parallel angles: form, injuries, tactics, H2H, odds' },
    { title: 'Verify', detail: 'adversarial 2-of-3 verification of load-bearing claims' },
    { title: 'Write', detail: 'synthesize into the house report format' },
  ],
}

// args: { date:"2026-06-12", homeAbbr, awayAbbr, homeName, awayName, venue, city, group, kickoffLocal, kickoffUtc }
// The Workflow runtime delivers `args` as a JSON STRING — parse it.
let M = args
if (typeof M === 'string') {
  try { M = JSON.parse(M) } catch { M = {} }
}
M = M || {}
if (!M.homeName || !M.awayName) {
  return { error: 'missing match params', got: M, slug: null, markdown: null }
}
const TITLE = `${M.homeName} vs ${M.awayName}`
const TAG = `${M.date} · ${M.group ?? ''} · ${M.venue ?? ''}${M.city ? ', ' + M.city : ''}`

const CLAIMS = {
  type: 'object',
  required: ['claims'],
  properties: {
    claims: {
      type: 'array',
      items: {
        type: 'object',
        required: ['text', 'category'],
        properties: {
          text: { type: 'string', description: 'a single falsifiable factual claim' },
          category: { type: 'string', enum: ['form', 'injury', 'tactics', 'h2h', 'odds', 'venue', 'other'] },
          sourceUrl: { type: 'string' },
        },
      },
    },
  },
}

const VERDICT = {
  type: 'object',
  required: ['verdict'],
  properties: {
    verdict: { type: 'string', enum: ['confirmed', 'refuted', 'unverifiable'] },
    note: { type: 'string' },
  },
}

const ANGLES = [
  { key: 'form', q: `Recent form and results (2026, last 8-10 matches), qualifying path, and current squad situation for ${M.homeName} and ${M.awayName} ahead of their World Cup 2026 match on ${M.date}.` },
  { key: 'injury', q: `Injuries, suspensions, and confirmed/expected lineups for ${M.homeName} and ${M.awayName} for their World Cup 2026 match on ${M.date}. Any team news from the last week.` },
  { key: 'tactics', q: `Tactical setup, formations, key players, strengths and weaknesses of ${M.homeName} and ${M.awayName} under their current coaches, World Cup 2026.` },
  { key: 'h2h', q: `Head-to-head history between ${M.homeName} and ${M.awayName}, plus relevant World Cup 2026 group context (Group ${M.group ?? ''}), venue factors at ${M.venue ?? 'the stadium'} ${M.city ? 'in ' + M.city : ''}.` },
  { key: 'odds', q: `Betting odds and implied probabilities for ${M.homeName} vs ${M.awayName} World Cup 2026 (${M.date}): moneyline win/draw/win across sportsbooks, over/under, BTTS, and any Kalshi/prediction-market pricing.` },
]

phase('Research')
const research = await parallel(
  ANGLES.map((a) => () =>
    agent(
      `You are a football betting analyst researching ${TITLE} (World Cup 2026, ${M.date}). ${a.q}\n` +
        `Use web search. Extract concrete, falsifiable claims (scores, dates, named players, odds with numbers). ` +
        `Prefer primary/official sources. Return the claims you found.`,
      { label: `research:${a.key}`, phase: 'Research', schema: CLAIMS, agentType: 'Explore' }
    )
  )
)

const allClaims = research.filter(Boolean).flatMap((r) => r.claims || [])
// Verify only the load-bearing categories (form/injury/odds/h2h); cap to control cost.
const toVerify = allClaims.filter((c) => ['form', 'injury', 'odds', 'h2h'].includes(c.category)).slice(0, 18)
log(`${allClaims.length} claims gathered, verifying ${toVerify.length}`)

phase('Verify')
const verified = await parallel(
  toVerify.map((c) => () =>
    agent(
      `Adversarially fact-check this claim about ${TITLE} (World Cup 2026):\n"${c.text}"\n` +
        `Search the web. Return confirmed only if a credible source supports it; refuted if contradicted; ` +
        `unverifiable if you cannot find support. Default to unverifiable when uncertain.`,
      { label: `verify:${c.category}`, phase: 'Verify', schema: VERDICT, agentType: 'Explore' }
    ).then((v) => ({ ...c, ...v }))
  )
)

const confirmed = verified.filter(Boolean).filter((c) => c.verdict === 'confirmed')
const refuted = verified.filter(Boolean).filter((c) => c.verdict === 'refuted')
const unconfirmed = allClaims.filter((c) => !toVerify.includes(c)) // context-only, label clearly

phase('Write')
const report = await agent(
  `You are the world's best football betting analyst. Write a pre-match report for **${TITLE}** ` +
    `(FIFA World Cup 2026, ${TAG}).\n\n` +
    `CONFIRMED facts (verified 2/3 adversarially — you may state these directly):\n` +
    confirmed.map((c) => `- [${c.category}] ${c.text}`).join('\n') +
    `\n\nREFUTED claims (do NOT use; note if they correct a common belief):\n` +
    (refuted.map((c) => `- ${c.text}`).join('\n') || '(none)') +
    `\n\nUNVERIFIED context (label as reporting, not fact):\n` +
    unconfirmed.slice(0, 25).map((c) => `- [${c.category}] ${c.text}`).join('\n') +
    `\n\nWrite GitHub-flavored markdown matching this structure exactly:\n` +
    `# ${TITLE}\n**${TAG}** with kickoff line.\n` +
    `Then sections: (1) Confirmed lineups/form, (2) Form summary both sides, (3) Availability, ` +
    `(4) Tactical read + key matchups, (5) Head-to-head & situational (venue/altitude/motivation), ` +
    `(6) Market — odds table + no-vig implied probabilities + Kalshi if found, ` +
    `(7) Model — your W/D/L % estimate, most likely scorelines, lean (Under/Over, BTTS), ` +
    `(8) Recommendation — where the market may be mispriced, sized cautiously (quarter-Kelly framing), ` +
    `and an explicit honest note that single-match edges are thin and sizing should be conservative.\n` +
    `Distinguish confirmed facts from speculation throughout. End with a short Caveats line. ` +
    `This is a DRAFT for human review before any wager. Be rigorous, concrete, and concise.`,
  { label: 'write-report', phase: 'Write' }
)

return {
  title: TITLE,
  slug: `${M.date}-${M.homeAbbr}-${M.awayAbbr}`,
  markdown: report,
  stats: { gathered: allClaims.length, verified: toVerify.length, confirmed: confirmed.length, refuted: refuted.length },
}
