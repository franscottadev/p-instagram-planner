// Validation and decisions for marketing posts shared by the admin UI actions and the Studio API. Pure: runs under node --test.
import { checkMedia, normalizeHashtags, rawCaptionLength, type PostKind } from "./caption.ts";

export const KINDS: PostKind[] = ["image", "carousel", "reel", "story"];
export const MIN_LEAD_MS = 60_000;
/** A file of a post. It lives in the local `media/` folder (`path`); `url` appears once it was uploaded to the public host (only needed to publish). `hostId` lets the host copy be deleted afterwards. */
export type MediaItem = { url?: string; path?: string; hostId?: string; type: "image" | "video"; w?: number; h?: number };
export const LOCAL_MEDIA_RE = /^media\/[A-Za-z0-9-]{8,60}\.(jpg|png|webp|mp4|mov)$/;
/** Where the screen can show the file: the local copy when there is one, otherwise the hosted URL. */
export const mediaSrc = (m: MediaItem): string => (m.path ? `/api/media/file/${m.path.slice(6)}` : (m.url ?? ""));
/** True when some file still has to be uploaded to the public host before Instagram can fetch it. */
export const needsHosting = (media: MediaItem[]): boolean => media.some((m) => !m.url);
const dim = (n: unknown): number | undefined => (typeof n === "number" && Number.isInteger(n) && n > 0 && n < 20000 ? n : undefined);
export const MAX_NOTES = 2000;
export type NewPost = { kind: PostKind; caption: string; hashtags: string[]; media: MediaItem[]; productSlugs: string[]; plannedDate: string | null; notes: string };

export function sanitizeMedia(input: unknown): MediaItem[] {
  if (!Array.isArray(input)) return [];
  const out: MediaItem[] = [];
  for (const m of input) {
    const { url, path, hostId, type } = (m ?? {}) as { url?: unknown; path?: unknown; hostId?: unknown; type?: unknown };
    const okUrl = typeof url === "string" && /^https:\/\//.test(url) && url.length <= 1000;
    const okPath = typeof path === "string" && LOCAL_MEDIA_RE.test(path);
    if (!okUrl && !okPath) continue;
    if (type !== "image" && type !== "video") continue;
    const w = dim((m as { w?: unknown }).w), h = dim((m as { h?: unknown }).h);
    out.push({ ...(okUrl ? { url: url as string } : {}), ...(okPath ? { path: path as string } : {}), ...(okUrl && typeof hostId === "string" && hostId.length <= 300 ? { hostId } : {}), type, ...(w && h ? { w, h } : {}) });
    if (out.length === 10) break;
  }
  return out;
}

export function sanitizeSlugs(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const out: string[] = [];
  for (const s of input) if (typeof s === "string" && /^[a-z0-9][a-z0-9-]{0,79}$/.test(s) && !out.includes(s)) out.push(s);
  return out.slice(0, 10);
}

/** A real calendar day "YYYY-MM-DD" ("2026-02-30" is not one). */
function isDay(v: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const t = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === v;
}

/** Drafts in the order they are meant to go out: nearest planned day first, undated last; ties show the newest first. */
export function compareDrafts(a: { planned_date?: string | null; created_at: string }, b: { planned_date?: string | null; created_at: string }): number {
  const x = a.planned_date ?? "", y = b.planned_date ?? "";
  if (x === y) return b.created_at.localeCompare(a.created_at);
  if (!x || !y) return x ? -1 : 1;
  return x.localeCompare(y);
}

/** Request body -> post fields, or a Spanish error. A draft may be incomplete; media rules are enforced when scheduling. */
export function parseNewPost(body: unknown): NewPost | { error: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  if (!KINDS.includes(b.kind as PostKind)) return { error: "Tipo inválido (image, carousel, reel o story)." };
  const caption = typeof b.caption === "string" ? b.caption.trim() : "";
  const hashtags = normalizeHashtags(b.hashtags);
  if (rawCaptionLength(caption, hashtags) > 2200) return { error: "El texto supera los 2200 caracteres." };
  const day = b.plannedDate ?? "";
  if (typeof day !== "string" || (day !== "" && !isDay(day))) return { error: "Fecha potencial inválida (AAAA-MM-DD)." };
  const notes = typeof b.notes === "string" ? b.notes.trim() : "";
  if (notes.length > MAX_NOTES) return { error: `La nota supera los ${MAX_NOTES} caracteres.` };
  return { kind: b.kind as PostKind, caption, hashtags, media: sanitizeMedia(b.media), productSlugs: sanitizeSlugs(b.productSlugs), plannedDate: day || null, notes };
}

/** A schedule time must parse and be at least a minute ahead. */
export function parseWhen(value: unknown, now: Date): { when: Date } | { error: string } {
  const when = typeof value === "string" ? new Date(value) : null;
  if (!when || Number.isNaN(when.getTime()) || when.getTime() < now.getTime() + MIN_LEAD_MS) return { error: "Elegí una fecha y hora en el futuro." };
  return { when };
}

/** A post can only be scheduled when its saved content is publishable. */
export const scheduleBlocker = (p: { kind: PostKind; media: MediaItem[] }): string | null => checkMedia(p.kind, p.media);

export type RemoveMode = "delete" | "soft" | "blocked";
/**
 * Published posts cannot be deleted through Composio, so the first removal only hides them (soft). A post that is already hidden
 * ("archived") can then be deleted for good; a post being published is untouchable.
 */
export function removeMode(status: string, hidden = false): RemoveMode {
  if (status === "publishing") return "blocked";
  return status === "published" && !hidden ? "soft" : "delete";
}
