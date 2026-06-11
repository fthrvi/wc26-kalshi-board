import { NextResponse } from "next/server";
import { getLiveMatch, getTimeline } from "@/lib/fifa";
import { buildBoard } from "@/lib/board";
import { getPositions, isAuthed } from "@/lib/kalshi";
import { enrichPosition } from "@/lib/positions";
import { loadDossier, computeFormationRecord, recentForm } from "@/lib/dossier";

export const dynamic = "force-dynamic";

function dossierFor(abbr: string | undefined) {
  if (!abbr) return null;
  const d = loadDossier(abbr);
  if (!d) return null;
  const formationRecord = d.formationRecord?.length ? d.formationRecord : computeFormationRecord(d.matchLog ?? []);
  const log = d.matchLog ?? [];
  const last = recentForm(log, 6);
  const wdl = log.reduce(
    (a, m) => ((a[m.result] = (a[m.result] ?? 0) + 1), a),
    {} as Record<string, number>
  );
  return { ...d, formationRecord, recent: last, wdl };
}

function loc(arr: any): string | null {
  if (Array.isArray(arr) && arr.length > 0) return arr[0]?.Description ?? null;
  return null;
}

function teamDetail(raw: any) {
  if (!raw) return null;
  const players = (raw.Players ?? []).map((p: any) => ({
    name: loc(p.PlayerName),
    shirt: p.ShirtNumber,
    position: p.Position,
    starter: p.Status === 1,
    captain: Boolean(p.Captain),
  }));
  return {
    abbr: raw.Abbreviation,
    name: loc(raw.TeamName),
    score: raw.Score ?? null,
    tactics: raw.Tactics ?? null,
    coach: loc(raw.Coaches?.[0]?.Name),
    starters: players.filter((p: any) => p.starter),
    bench: players.filter((p: any) => !p.starter),
    goals: (raw.Goals ?? []).map((g: any) => ({
      minute: g.Minute,
      player: g.IdPlayer,
      type: g.Type,
    })),
  };
}

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  try {
    const [live, board, timeline, rawPositions] = await Promise.all([
      getLiveMatch(params.id),
      buildBoard(),
      getTimeline(params.id),
      isAuthed() ? getPositions().catch(() => []) : Promise.resolve([]),
    ]);
    const summary = board.matches.find((m) => m.id === params.id) ?? null;
    if (!summary) return NextResponse.json({ error: "unknown match" }, { status: 404 });

    // Your Kalshi position(s) on THIS match, marked to the match's own legs.
    const legByTicker = new Map<string, { match: any; leg: any }>();
    for (const leg of summary.market?.legs ?? []) legByTicker.set(leg.ticker, { match: summary, leg });
    const eventTicker = summary.market?.eventTicker ?? null;
    const positions = eventTicker
      ? rawPositions
          .filter((p) => p.ticker.startsWith(eventTicker))
          .map((p) => enrichPosition(p, legByTicker.get(p.ticker)))
      : [];

    let detail: any = null;
    if (live) {
      detail = {
        status: live.MatchStatus,
        period: live.Period,
        matchTime: live.MatchTime,
        attendance: live.Attendance,
        possession: live.BallPossession?.OverallHome != null
          ? { home: live.BallPossession.OverallHome, away: live.BallPossession.OverallAway }
          : null,
        officials: (live.Officials ?? []).map((o: any) => ({
          name: loc(o.Name ?? o.OfficialName),
          type: o.OfficialType ?? o.TypeLocalized?.[0]?.Description ?? null,
        })),
        home: teamDetail(live.HomeTeam),
        away: teamDetail(live.AwayTeam),
        winner: live.Winner ?? null,
      };
    }
    const dossiers = {
      home: dossierFor(summary.home?.abbr),
      away: dossierFor(summary.away?.abbr),
    };

    return NextResponse.json({
      summary,
      detail,
      timeline,
      positions,
      dossiers,
      authed: isAuthed(),
      generatedAt: new Date().toISOString(),
    });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "match failed" }, { status: 502 });
  }
}
