import { NextResponse } from "next/server";
import { buildBoard } from "@/lib/board";
import { loadDossier, computeFormationRecord, recentForm } from "@/lib/dossier";
import { reportForMatch, readReport } from "@/lib/reports";
import { matchInsight, aiConfigured } from "@/lib/ai";

export const dynamic = "force-dynamic";

function dossier(abbr?: string) {
  if (!abbr) return null;
  const d = loadDossier(abbr);
  if (!d) return null;
  return {
    coach: d.coach,
    primaryFormation: d.primaryFormation,
    style: d.style,
    recent: recentForm(d.matchLog ?? [], 6),
    formationRecord: d.formationRecord?.length ? d.formationRecord : computeFormationRecord(d.matchLog ?? []),
  };
}

export async function POST(_req: Request, { params }: { params: { id: string } }) {
  if (!aiConfigured()) {
    return NextResponse.json({ ok: false, error: "No AI key configured. Add one in Settings → AI model key." }, { status: 400 });
  }
  try {
    const board = await buildBoard();
    const m = board.matches.find((x) => x.id === params.id);
    if (!m || !m.home || !m.away) return NextResponse.json({ ok: false, error: "unknown match" }, { status: 404 });

    const reportMeta = reportForMatch(m.home.abbr, m.away.abbr, m.utcDate);
    const reportExcerpt = reportMeta ? readReport(reportMeta.slug) : null;

    const text = await matchInsight({
      home: m.home.name,
      away: m.away.name,
      model: m.model,
      market: m.market,
      dossiers: { home: dossier(m.home.abbr), away: dossier(m.away.abbr) },
      reportExcerpt,
    });
    return NextResponse.json({ ok: true, text });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message ?? "ai insight failed" }, { status: 500 });
  }
}
