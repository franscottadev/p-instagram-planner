import type { Db } from "./db.ts";
import { duePosts, markFailed, markPublished, markPublishing, setMedia } from "./posts.ts";
import type { MediaItem } from "../core/post-core.ts";
import { publishPost, type IgClient } from "../core/publish.ts";

// One scheduler pass: publish what is due. All I/O is injected, so it is tested with fakes.
/** A post that is this much past its time when the app wakes up is NOT published late: it is flagged so the person decides. */
export const GRACE_MS = 2 * 3600_000;
export const LOST_MESSAGE = "La app estaba cerrada a la hora programada. Revisá y volvé a programar.";

export type TickResult = { published: string[]; processing: string[]; failed: string[]; lost: string[]; skipped: boolean };

export async function tick(db: Db, ig: (IgClient & { permalink?(id: string): Promise<string | null> }) | null, opts: { publishEnabled: boolean; now?: Date; graceMs?: number; /** Uploads local files to the public host just before publishing. */ host?: (media: MediaItem[]) => Promise<MediaItem[] | { error: string }>; /** Deletes the public copies once the post is out. */ unhost?: (media: MediaItem[]) => Promise<MediaItem[]> }): Promise<TickResult> {
  const now = opts.now ?? new Date();
  const out: TickResult = { published: [], processing: [], failed: [], lost: [], skipped: false };
  if (!opts.publishEnabled || !ig) return { ...out, skipped: true };
  const grace = opts.graceMs ?? GRACE_MS;
  for (const p of duePosts(db, now)) {
    // A container already in progress is always resumed; only a post that never started can be "lost".
    if (!p.ig_container_id && p.scheduled_at && now.getTime() - new Date(p.scheduled_at).getTime() > grace) {
      markFailed(db, p.id, LOST_MESSAGE, false, now);
      out.lost.push(p.id);
      continue;
    }
    let media = p.media;
    if (opts.host && !p.ig_container_id) {
      const hosted = await opts.host(media);
      if ("error" in hosted) { markFailed(db, p.id, hosted.error, true, now); out.failed.push(p.id); continue; }
      if (hosted !== media) { media = hosted; setMedia(db, p.id, media, now); }
    }
    const ready = media.filter((m): m is MediaItem & { url: string } => !!m.url);
    if (ready.length !== media.length && !p.ig_container_id) { markFailed(db, p.id, "Faltan subir archivos al hosting de imágenes. Revisá Configuración > Hosting de imágenes.", true, now); out.failed.push(p.id); continue; }
    const outcome = await publishPost({ id: p.id, kind: p.kind, caption: p.caption, hashtags: p.hashtags, media: ready, ig_container_id: p.ig_container_id, attempts: p.attempts }, ig);
    if (outcome.state === "published") {
      markPublished(db, p.id, outcome.igMediaId, (await ig.permalink?.(outcome.igMediaId)) ?? null, now);
      out.published.push(p.id);
      if (opts.unhost) { const kept = await opts.unhost(media).catch(() => media); if (kept !== media) setMedia(db, p.id, kept, now); }
    } else if (outcome.state === "processing") {
      markPublishing(db, p.id, outcome.containerId, now);
      out.processing.push(p.id);
    } else {
      markFailed(db, p.id, outcome.error, outcome.retry, now);
      out.failed.push(p.id);
    }
  }
  return out;
}
