// Caption drafting rules for Instagram. Pure: the model call lives in ai.ts, so this runs under node --test.
// Instagram limits: caption 2200 chars, at most 5 hashtags (since Dec 2025), carousel 2-10 items.

export const MAX_CAPTION = 2200;
export const MAX_HASHTAGS = 5;
export type PostKind = "image" | "carousel" | "reel" | "story";
export type CaptionDraft = { caption: string; hashtags: string[] };

/** "#Mi Marca!" -> "mimarca": lowercase letters/digits/underscore only, no leading #. Empty result is dropped. */
export function normalizeHashtags(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const out: string[] = [];
  for (const raw of input) {
    if (typeof raw !== "string") continue;
    const tag = raw.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9_]/g, "");
    if (tag && !out.includes(tag)) out.push(tag);
    if (out.length === MAX_HASHTAGS) break;
  }
  return out;
}

/** Model output -> draft. Accepts bare JSON or JSON inside a fenced block. Null when it cannot be read. */
export function parseCaptionDraft(text: string): CaptionDraft | null {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return null;
  let obj: unknown;
  try {
    obj = JSON.parse(m[0]);
  } catch {
    return null;
  }
  if (!obj || typeof obj !== "object") return null;
  const { caption, hashtags } = obj as { caption?: unknown; hashtags?: unknown };
  if (typeof caption !== "string" || !caption.trim()) return null;
  return { caption: caption.trim().slice(0, MAX_CAPTION), hashtags: normalizeHashtags(hashtags) };
}

/** Length of caption + hashtags BEFORE any trimming (composeCaption cuts at MAX_CAPTION, so it cannot be used to validate). */
export function rawCaptionLength(caption: string, hashtags: string[]): number {
  const tags = normalizeHashtags(hashtags).map((t) => `#${t}`).join(" ");
  return caption.trim().length + (tags ? tags.length + 2 : 0);
}

/** Final text sent to Instagram: caption, blank line, hashtags. Total never exceeds MAX_CAPTION. */
export function composeCaption(caption: string, hashtags: string[]): string {
  const tags = normalizeHashtags(hashtags).map((t) => `#${t}`).join(" ");
  const text = tags ? `${caption.trim()}\n\n${tags}` : caption.trim();
  if (text.length <= MAX_CAPTION) return text;
  return caption.trim().slice(0, MAX_CAPTION - (tags ? tags.length + 2 : 0)) + (tags ? `\n\n${tags}` : "");
}

/** Media rules per kind. Returns an error message in Spanish or null when the set is valid for publishing. */
export function checkMedia(kind: PostKind, media: { type: "image" | "video" }[]): string | null {
  if (kind === "image") return media.length === 1 && media[0].type === "image" ? null : "Un post de imagen necesita exactamente 1 imagen.";
  if (kind === "reel") return media.length === 1 && media[0].type === "video" ? null : "Un reel necesita exactamente 1 video.";
  if (kind === "story") return media.length === 1 ? null : "Una historia necesita exactamente 1 imagen o 1 video.";
  return media.length >= 2 && media.length <= 10 ? null : "Un carrusel necesita entre 2 y 10 archivos.";
}

/** What the feed shows before "... más": the first `limit` characters, cut at a word boundary. */
export const FEED_LIMIT = 125;
export function feedPreview(text: string, limit = FEED_LIMIT): { shown: string; truncated: boolean } {
  if (text.length <= limit) return { shown: text, truncated: false };
  const cut = text.slice(0, limit);
  const space = cut.lastIndexOf(" ");
  return { shown: (space > limit * 0.6 ? cut.slice(0, space) : cut).trimEnd(), truncated: true };
}
