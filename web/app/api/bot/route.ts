import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { getSuggestions } from "@/lib/bot";
import { placeOrder } from "@/lib/kalshi";

export const dynamic = "force-dynamic";

const LOG = path.resolve(process.cwd(), "data", "botlog.json");

function readLog(): any[] {
  try {
    return JSON.parse(fs.readFileSync(LOG, "utf8"));
  } catch {
    return [];
  }
}

export async function GET() {
  try {
    const data = await getSuggestions();
    return NextResponse.json({ ...data, log: readLog().slice(-50).reverse() });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "bot failed" }, { status: 502 });
  }
}

/** Places ONE order, only ever user-initiated from the UI confirm flow. */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const order = await placeOrder({
      ticker: String(body.ticker ?? ""),
      count: Number(body.contracts),
      yesPriceCents: Number(body.priceCents),
    });
    const entry = {
      at: new Date().toISOString(),
      ticker: body.ticker,
      contracts: body.contracts,
      priceCents: body.priceCents,
      legLabel: body.legLabel ?? null,
      matchLabel: body.matchLabel ?? null,
      orderId: order?.order?.order_id ?? null,
      status: order?.order?.status ?? "submitted",
    };
    const log = readLog();
    log.push(entry);
    fs.mkdirSync(path.dirname(LOG), { recursive: true });
    fs.writeFileSync(LOG, JSON.stringify(log, null, 2));
    return NextResponse.json({ ok: true, entry });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message ?? "order failed" }, { status: 400 });
  }
}
