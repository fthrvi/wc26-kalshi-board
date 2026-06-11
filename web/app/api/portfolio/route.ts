import { NextResponse } from "next/server";
import { getBalance, getPortfolioValue, getPositions, isAuthed } from "@/lib/kalshi";
import { buildBoard } from "@/lib/board";
import { enrichPosition, legIndexFromBoard } from "@/lib/positions";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    if (!isAuthed()) {
      return NextResponse.json({ authed: false, balanceCents: null, positions: [] });
    }
    const [balanceCents, portfolioValueCents, positions, board] = await Promise.all([
      getBalance().catch(() => null),
      getPortfolioValue().catch(() => null),
      getPositions(),
      buildBoard(),
    ]);

    const legByTicker = legIndexFromBoard(board.matches);
    let totalPnl = 0;
    let havePnl = false;
    const enriched = positions.map((p) => {
      const e = enrichPosition(p, legByTicker.get(p.ticker));
      if (e.markPnlCents != null) {
        totalPnl += e.markPnlCents + (p.realizedPnlCents ?? 0);
        havePnl = true;
      }
      return e;
    });

    return NextResponse.json({
      authed: true,
      balanceCents,
      portfolioValueCents,
      totalPnlCents: havePnl ? totalPnl : null,
      positions: enriched,
    });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "portfolio failed" }, { status: 502 });
  }
}
