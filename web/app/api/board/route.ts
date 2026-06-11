import { NextResponse } from "next/server";
import { buildBoard } from "@/lib/board";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const board = await buildBoard();
    return NextResponse.json(board);
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "board failed" }, { status: 502 });
  }
}
