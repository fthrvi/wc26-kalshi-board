import { NextResponse } from "next/server";
import { readState, readLog, arm, disarm, tick, envEnabled } from "@/lib/autobot";
import { isAuthed } from "@/lib/kalshi";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    envEnabled: envEnabled(),
    authed: isAuthed(),
    state: readState(),
    log: readLog().slice(-40).reverse(),
  });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const action = String(body.action ?? "");

    if (action === "arm") {
      const state = arm({
        mode: body.mode === "live" ? "live" : "dry",
        minutes: Number(body.minutes),
        maxStakePerOrderUsd: Number(body.maxStakePerOrderUsd),
        maxTotalSpendUsd: Number(body.maxTotalSpendUsd),
        maxNewPositions: Number(body.maxNewPositions),
        minEdgePts: Number(body.minEdgePts),
      });
      return NextResponse.json({ ok: true, state });
    }
    if (action === "disarm") {
      return NextResponse.json({ ok: true, state: disarm("manual") });
    }
    if (action === "tick") {
      const result = await tick();
      return NextResponse.json({ ok: true, ...result });
    }
    return NextResponse.json({ ok: false, error: "unknown action" }, { status: 400 });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message ?? "auto failed" }, { status: 400 });
  }
}
