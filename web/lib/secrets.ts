import fs from "node:fs";
import path from "node:path";

/**
 * Server-side secret store for a SELF-HOSTED instance.
 *
 * Keys live ONLY on the machine running this app, in a gitignored file
 * (data/secrets.local.json) or environment variables — never in the browser,
 * never in the repo. The Settings page writes here via the server; the browser
 * never receives the secret values back (the API returns only "configured: true"
 * booleans and masked previews).
 */

const FILE = path.resolve(process.cwd(), "data", "secrets.local.json");

export type Secrets = {
  kalshiKeyId?: string;
  kalshiPrivateKey?: string; // PEM contents
  anthropicApiKey?: string;
  anthropicModel?: string;
};

let cache: { at: number; data: Secrets } | null = null;

function readFile(): Secrets {
  if (cache && Date.now() - cache.at < 3000) return cache.data;
  let data: Secrets = {};
  try {
    data = JSON.parse(fs.readFileSync(FILE, "utf8"));
  } catch {
    data = {};
  }
  cache = { at: Date.now(), data };
  return data;
}

/** Read a secret: prefer env vars (12-factor), fall back to the local file. */
export function getSecret(key: keyof Secrets): string | undefined {
  const envMap: Record<keyof Secrets, string> = {
    kalshiKeyId: "KALSHI_API_KEY_ID",
    kalshiPrivateKey: "KALSHI_PRIVATE_KEY",
    anthropicApiKey: "ANTHROPIC_API_KEY",
    anthropicModel: "ANTHROPIC_MODEL",
  };
  const fromEnv = process.env[envMap[key]];
  if (fromEnv) return fromEnv;
  // Special case: Kalshi private key may be supplied as a file path via env.
  if (key === "kalshiPrivateKey") {
    const p = process.env.KALSHI_PRIVATE_KEY_PATH;
    if (p && fs.existsSync(p)) return fs.readFileSync(p, "utf8");
  }
  return readFile()[key];
}

/** Merge-update the local secrets file (only provided keys are changed). */
export function updateSecrets(patch: Partial<Secrets>): void {
  const current = readFile();
  const next = { ...current };
  for (const [k, v] of Object.entries(patch)) {
    if (v === "" || v == null) delete (next as any)[k];
    else (next as any)[k] = v;
  }
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(next, null, 2), { mode: 0o600 });
  cache = { at: Date.now(), data: next };
}

function mask(v: string | undefined): string | null {
  if (!v) return null;
  if (v.length <= 8) return "••••";
  return `${v.slice(0, 4)}…${v.slice(-4)}`;
}

/** Safe status for the UI — booleans + masked previews, never raw secrets. */
export function secretsStatus() {
  return {
    kalshiKeyId: { configured: Boolean(getSecret("kalshiKeyId")), preview: mask(getSecret("kalshiKeyId")) },
    kalshiPrivateKey: { configured: Boolean(getSecret("kalshiPrivateKey")), preview: getSecret("kalshiPrivateKey") ? "PEM loaded" : null },
    anthropicApiKey: { configured: Boolean(getSecret("anthropicApiKey")), preview: mask(getSecret("anthropicApiKey")) },
    anthropicModel: { configured: Boolean(getSecret("anthropicModel")), preview: getSecret("anthropicModel") ?? "claude-opus-4-8 (default)" },
  };
}
