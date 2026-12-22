// Which published posts no longer exist on Instagram. Pure: runs under node --test. A post is only hidden when BOTH checks
// agree: it is missing from the account's media list, and asking Instagram for it by id answers "does not exist".
export type PublishedRef = { id: string; ig_media_id: string; published_at: string; kind?: string };
export type Listed = { items: { id: string; timestamp?: string }[]; hasMore: boolean };

/** Instagram's answer for a deleted object (observed 2026-11-22: IGApiException code 100, "does not exist ..."). Network, token or quota errors do NOT match. */
export const isNotFound = (error: string | null | undefined): boolean => !!error && /code 100/i.test(error) && /does not exist/i.test(error);

const TOLERANCE_MS = 120_000; // our published_at is a few seconds after Instagram's timestamp

/**
 * Posts that should appear in `listed` but do not. With more pages than were read, older posts are unknown and never flagged.
 * Stories are never flagged: they are not in the media list and they expire after 24 h without having been deleted.
 */
export function missingCandidates(published: PublishedRef[], listed: Listed): PublishedRef[] {
  const present = new Set(listed.items.map((m) => m.id));
  const stamps = listed.items.map((m) => (m.timestamp ? Date.parse(m.timestamp) : NaN)).filter((t) => !Number.isNaN(t));
  const oldest = stamps.length ? Math.min(...stamps) : null;
  return published.filter((p) => {
    if (p.kind === "story" || present.has(p.ig_media_id)) return false;
    if (!listed.hasMore) return true;
    if (oldest === null) return false;
    return Date.parse(p.published_at) > oldest + TOLERANCE_MS;
  });
}
