import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { secretsStatus, updateSecrets, type Secrets } from "@/lib/secrets";

export const dynamic = "force-dynamic";

export async function GET() {
  // Never returns raw secret values — only configured booleans + masked previews.
  return NextResponse.json({ status: secretsStatus() });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const patch: Partial<Secrets> = {};

    if (typeof body.kalshiKeyId === "string") patch.kalshiKeyId = body.kalshiKeyId.trim();
    if (typeof body.anthropicApiKey === "string") patch.anthropicApiKey = body.anthropicApiKey.trim();
    if (typeof body.anthropicModel === "string") patch.anthropicModel = body.anthropicModel.trim();

    if (typeof body.kalshiPrivateKey === "string" && body.kalshiPrivateKey.trim()) {
      const pem = body.kalshiPrivateKey.trim();
      // Validate it parses as a private key before storing — fail fast on paste errors.
      try {
        crypto.createPrivateKey(pem);
      } catch {
        return NextResponse.json({ ok: false, error: "That does not parse as a valid private key (PEM)." }, { status: 400 });
      }
      patch.kalshiPrivateKey = pem;
    }

    updateSecrets(patch);
    return NextResponse.json({ ok: true, status: secretsStatus() });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message ?? "settings failed" }, { status: 400 });
  }
}

export async function DELETE() {
  // Clear all stored secrets (does not touch env-var-provided keys).
  updateSecrets({ kalshiKeyId: "", kalshiPrivateKey: "", anthropicApiKey: "", anthropicModel: "" });
  return NextResponse.json({ ok: true, status: secretsStatus() });
}
