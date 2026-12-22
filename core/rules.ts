// When a marketing post is due and how Composio answers are read. Pure: runs under node --test.
export const MAX_ATTEMPTS = 3;
/** A post left "publishing" (container created, still processing) is picked up again after this long. */
export const RESUME_AFTER_MS = 90_000;

export type DueCandidate = { status: string; scheduled_at: string | null; ig_container_id: string | null; updated_at: string; attempts: number };

export function isDue(p: DueCandidate, now: Date): boolean {
  if (p.attempts >= MAX_ATTEMPTS) return false;
  if (p.status === "scheduled") return !!p.scheduled_at && new Date(p.scheduled_at).getTime() <= now.getTime();
  if (p.status === "publishing") return !!p.ig_container_id && now.getTime() - new Date(p.updated_at).getTime() >= RESUME_AFTER_MS;
  return false;
}

/** Caption exactly as written. Composio's docs say to encode "#" as %23, but a real post showed that publishes the literal "%23" (2026-11-22), so no encoding. */
export const captionForApi = (text: string): string => text;

const asObject = (v: unknown): Record<string, unknown> | null => {
  if (typeof v === "string") {
    try {
      return asObject(JSON.parse(v));
    } catch {
      return null;
    }
  }
  return v && typeof v === "object" ? (v as Record<string, unknown>) : null;
};

/** Finds `id` (or `creation_id`) in a tool response: data may be a JSON string, an object, or nested one level more. */
export function extractId(data: unknown): string | null {
  const o = asObject(data);
  if (!o) return null;
  for (const k of ["id", "creation_id"]) if (typeof o[k] === "string" || typeof o[k] === "number") return String(o[k]);
  return o.data !== undefined ? extractId(o.data) : null;
}

/** Container processing state: FINISHED | IN_PROGRESS | ERROR | EXPIRED | PUBLISHED, or null when unreadable. */
export function extractStatusCode(data: unknown): string | null {
  const o = asObject(data);
  if (!o) return null;
  if (typeof o.status_code === "string") return o.status_code.toUpperCase();
  return o.data !== undefined ? extractStatusCode(o.data) : null;
}

/** The public URL of a published post in a tool response. Only an instagram.com https link is accepted, since we redirect to it. */
export function extractPermalink(data: unknown): string | null {
  const o = asObject(data);
  if (!o) return null;
  if (typeof o.permalink === "string") return /^https:\/\/(www\.)?instagram\.com\//.test(o.permalink) ? o.permalink : null;
  return o.data !== undefined ? extractPermalink(o.data) : null;
}
