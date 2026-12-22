import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { ENV_PATH } from "./paths.ts";

// Secrets live only in .env (never in the database, never returned by the API: the UI only learns whether a key is set).
export const SERVICE_KEYS = [
  "COMPOSIO_API_KEY", "COMPOSIO_USER_ID", "INSTAGRAM_BUSINESS_ACCOUNT_ID",
  "CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET",
  "PUBLISH_ENABLED",
] as const;
export type ServiceKey = (typeof SERVICE_KEYS)[number];

/** Replaces or appends KEY=value lines, keeping comments and unrelated lines. Values with spaces or quotes are quoted. */
export function mergeEnv(text: string, updates: Record<string, string>): string {
  const lines = text.split("\n");
  const seen = new Set<string>();
  const fmt = (v: string) => (/[\s"'#]/.test(v) ? JSON.stringify(v) : v);
  const out = lines.map((line) => {
    const m = line.match(/^([A-Z0-9_]+)=/);
    if (!m || !(m[1] in updates)) return line;
    seen.add(m[1]);
    return `${m[1]}=${fmt(updates[m[1]])}`;
  });
  while (out.length && out[out.length - 1] === "") out.pop();
  for (const [k, v] of Object.entries(updates)) if (!seen.has(k)) out.push(`${k}=${fmt(v)}`);
  return out.join("\n") + "\n";
}

export function saveEnv(updates: Record<string, string>, file = ENV_PATH): void {
  for (const [k, v] of Object.entries(updates)) {
    if (!(SERVICE_KEYS as readonly string[]).includes(k)) throw new Error(`Clave desconocida: ${k}`);
    if (/[\r\n]/.test(v)) throw new Error(`${k} no puede tener saltos de línea.`);
  }
  writeFileSync(file, mergeEnv(existsSync(file) ? readFileSync(file, "utf8") : "", updates), { mode: 0o600 });
  for (const [k, v] of Object.entries(updates)) process.env[k] = v;
}

export const isSet = (k: ServiceKey): boolean => !!process.env[k]?.trim();
export const envFlag = (k: ServiceKey): boolean => process.env[k] === "true";
