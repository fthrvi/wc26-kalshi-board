import Anthropic from "@anthropic-ai/sdk";
import { getSecret } from "./secrets";

export function aiConfigured(): boolean {
  return Boolean(getSecret("anthropicApiKey"));
}

/**
 * One-shot match analysis using the user's OWN Anthropic key (BYO).
 * This is a single API call — the deep multi-agent reports are generated
 * separately via the workflow tooling, not from the web app.
 */
export async function matchInsight(input: {
  home: string;
  away: string;
  model: any;
  market: any;
  dossiers: any;
  reportExcerpt?: string | null;
}): Promise<string> {
  const apiKey = getSecret("anthropicApiKey");
  if (!apiKey) throw new Error("No Anthropic API key configured (Settings → AI model key).");
  const model = getSecret("anthropicModel") || "claude-opus-4-8";

  const client = new Anthropic({ apiKey });

  const facts = {
    matchup: `${input.home} vs ${input.away}`,
    model: input.model
      ? {
          winProb: { [input.home]: input.model.pHome, draw: input.model.pDraw, [input.away]: input.model.pAway },
          expGoals: [input.model.lambdaHome, input.model.lambdaAway],
          topScores: input.model.topScores,
        }
      : null,
    kalshi: input.market?.legs?.map((l: any) => ({ leg: l.label, cents: l.cents, modelPct: l.modelPct, edgePts: l.edgePts })),
    home: input.dossiers?.home && { coach: input.dossiers.home.coach, formation: input.dossiers.home.primaryFormation, style: input.dossiers.home.style, recent: input.dossiers.home.recent, formationRecord: input.dossiers.home.formationRecord },
    away: input.dossiers?.away && { coach: input.dossiers.away.coach, formation: input.dossiers.away.primaryFormation, style: input.dossiers.away.style, recent: input.dossiers.away.recent, formationRecord: input.dossiers.away.formationRecord },
  };

  const res = await client.messages.create({
    model,
    max_tokens: 1200,
    system:
      "You are a sharp, honest football betting analyst. Given a match's model probabilities, " +
      "live Kalshi prices, and team dossiers, write a concise read (200-280 words): the tactical " +
      "story, where the model and market agree or disagree, and ONE clearly-reasoned position (or " +
      "an explicit 'no bet'). Be calibrated — single-match edges are thin and dominated by variance. " +
      "Never fabricate facts beyond what is provided. End with a one-line risk note. Plain prose, no preamble.",
    messages: [
      {
        role: "user",
        content:
          `Analyze this match from the data below.\n\n` +
          (input.reportExcerpt ? `Verified report excerpt:\n${input.reportExcerpt.slice(0, 2500)}\n\n` : "") +
          `Structured data:\n${JSON.stringify(facts, null, 2)}`,
      },
    ],
  });

  if (res.stop_reason === "refusal") return "The model declined to analyze this request.";
  const text = res.content.find((b) => b.type === "text");
  return (text && "text" in text ? text.text : "") || "No analysis produced.";
}
