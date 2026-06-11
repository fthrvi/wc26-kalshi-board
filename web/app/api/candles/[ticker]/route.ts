import { NextResponse } from "next/server";
import { getCandles } from "@/lib/kalshi";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: { ticker: string } }) {
  if (!/^[A-Z0-9-]+$/.test(params.ticker)) {
    return NextResponse.json({ candles: [] });
  }
  const candles = await getCandles(params.ticker, 72);
  return NextResponse.json({ candles });
}
