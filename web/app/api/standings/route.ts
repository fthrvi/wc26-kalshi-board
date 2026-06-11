import { NextResponse } from "next/server";
import { getFixtures } from "@/lib/fifa";
import { computeStandings } from "@/lib/standings";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const fixtures = await getFixtures();
    const groups = computeStandings(fixtures);
    return NextResponse.json({
      groups: [...groups.entries()].map(([name, rows]) => ({ name, rows })),
      generatedAt: new Date().toISOString(),
    });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "standings failed" }, { status: 502 });
  }
}
