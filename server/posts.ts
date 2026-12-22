import { randomUUID } from "node:crypto";
import type { Db } from "./db.ts";
import type { PostKind } from "../core/caption.ts";
import { removeMode, scheduleBlocker, type MediaItem, type NewPost } from "../core/post-core.ts";
import { isDue } from "../core/rules.ts";

// Posts table access. Rules live in core/; this file only reads and writes rows and enforces the state transitions.
export type PostRow = {
  id: string; kind: PostKind; caption: string; hashtags: string[]; media: MediaItem[]; status: string;
  scheduled_at: string | null; published_at: string | null; ig_media_id: string | null; ig_container_id: string | null; permalink: string | null;
  attempts: number; error: string | null; source: string; product_slugs: string[]; planned_date: string | null; notes: string;
  removed_at: string | null; created_at: string; updated_at: string;
};
export type Res<T = object> = ({ ok: true } & T) | { error: string };

type Raw = Omit<PostRow, "hashtags" | "media" | "product_slugs"> & { hashtags: string; media: string; product_slugs: string };
const hydrate = (r: Raw): PostRow => ({ ...r, hashtags: JSON.parse(r.hashtags), media: JSON.parse(r.media), product_slugs: JSON.parse(r.product_slugs) });

export function createPost(db: Db, post: NewPost, source = "ui", when?: Date, now = new Date()): Res<{ id: string }> {
  if (when) {
    const bad = scheduleBlocker(post);
    if (bad) return { error: bad };
  }
  const id = randomUUID();
  const t = now.toISOString();
  db.prepare(
    `INSERT INTO posts (id, kind, caption, hashtags, media, status, scheduled_at, source, product_slugs, planned_date, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, post.kind, post.caption, JSON.stringify(post.hashtags), JSON.stringify(post.media), when ? "scheduled" : "draft", when?.toISOString() ?? null, source, JSON.stringify(post.productSlugs), post.plannedDate, post.notes, t, t);
  return { ok: true, id };
}

export function getPost(db: Db, id: string): PostRow | null {
  const r = db.prepare("SELECT * FROM posts WHERE id = ?").get(id) as Raw | undefined;
  return r ? hydrate(r) : null;
}

export function listPosts(db: Db, q: { from?: string; to?: string; status?: string; includeRemoved?: boolean } = {}): PostRow[] {
  const where: string[] = [];
  const args: string[] = [];
  if (!q.includeRemoved) where.push("removed_at IS NULL");
  if (q.status) { where.push("status = ?"); args.push(q.status); }
  if (q.from) { where.push("COALESCE(published_at, scheduled_at) >= ?"); args.push(q.from); }
  if (q.to) { where.push("COALESCE(published_at, scheduled_at) <= ?"); args.push(q.to); }
  const sql = `SELECT * FROM posts ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY COALESCE(published_at, scheduled_at, created_at)`;
  return (db.prepare(sql).all(...args) as Raw[]).map(hydrate);
}

/** Replaces only the file list (for example after uploading to the host). Content and status stay as they are. */
export function setMedia(db: Db, id: string, media: MediaItem[], now = new Date()): void {
  db.prepare("UPDATE posts SET media=?, updated_at=? WHERE id=?").run(JSON.stringify(media), now.toISOString(), id);
}

/** Edits a post that is not published or being published. Changing content of a scheduled post keeps it scheduled only if still valid. */
export function updatePost(db: Db, id: string, patch: NewPost, now = new Date()): Res {
  const cur = getPost(db, id);
  if (!cur) return { error: "No existe el post." };
  if (cur.status === "publishing" || cur.status === "published") return { error: "Un post publicado o en proceso no se edita." };
  if (cur.status === "scheduled") {
    const bad = scheduleBlocker(patch);
    if (bad) return { error: bad };
  }
  db.prepare("UPDATE posts SET kind=?, caption=?, hashtags=?, media=?, product_slugs=?, planned_date=?, notes=?, ig_container_id=NULL, updated_at=? WHERE id=?")
    .run(patch.kind, patch.caption, JSON.stringify(patch.hashtags), JSON.stringify(patch.media), JSON.stringify(patch.productSlugs), patch.plannedDate, patch.notes, now.toISOString(), id);
  return { ok: true };
}

export function schedulePost(db: Db, id: string, when: Date, now = new Date()): Res {
  const cur = getPost(db, id);
  if (!cur) return { error: "No existe el post." };
  if (!["draft", "scheduled", "failed", "cancelled"].includes(cur.status)) return { error: "Este post ya no se puede programar." };
  const bad = scheduleBlocker(cur);
  if (bad) return { error: bad };
  db.prepare("UPDATE posts SET status='scheduled', scheduled_at=?, attempts=0, error=NULL, ig_container_id=NULL, updated_at=? WHERE id=?").run(when.toISOString(), now.toISOString(), id);
  return { ok: true };
}

export function unschedulePost(db: Db, id: string, now = new Date()): Res {
  const cur = getPost(db, id);
  if (!cur) return { error: "No existe el post." };
  if (cur.status !== "scheduled" && cur.status !== "failed") return { error: "Solo se despublica un post programado o con error." };
  db.prepare("UPDATE posts SET status='draft', scheduled_at=NULL, attempts=0, error=NULL, ig_container_id=NULL, updated_at=? WHERE id=?").run(now.toISOString(), id);
  return { ok: true };
}

/** Published posts are hidden first (Instagram cannot be asked to delete them), everything else is deleted for good. */
export function removePost(db: Db, id: string, now = new Date()): Res<{ mode: string }> {
  const cur = getPost(db, id);
  if (!cur) return { error: "No existe el post." };
  const mode = removeMode(cur.status, !!cur.removed_at);
  if (mode === "blocked") return { error: "El post se está publicando. Esperá un momento." };
  if (mode === "soft") db.prepare("UPDATE posts SET removed_at=?, updated_at=? WHERE id=?").run(now.toISOString(), now.toISOString(), id);
  else db.prepare("DELETE FROM posts WHERE id=?").run(id);
  return { ok: true, mode };
}

/** What the automatic resume needs to know: status and time of every post that is still pending. */
export function wakeCandidates(db: Db): { status: string; scheduled_at: string | null }[] {
  return db.prepare("SELECT status, scheduled_at FROM posts WHERE status IN ('scheduled','publishing') AND removed_at IS NULL").all() as { status: string; scheduled_at: string | null }[];
}

/** Posts that still need the app to be running: scheduled for later, or mid-publish. */
export function pendingCounts(db: Db): { scheduled: number; publishing: number } {
  const n = (status: string) => (db.prepare("SELECT COUNT(*) AS n FROM posts WHERE status = ? AND removed_at IS NULL").get(status) as { n: number }).n;
  return { scheduled: n("scheduled"), publishing: n("publishing") };
}

/** Posts the scheduler should work on now. */
export function duePosts(db: Db, now = new Date()): PostRow[] {
  const rows = (db.prepare("SELECT * FROM posts WHERE status IN ('scheduled','publishing') AND removed_at IS NULL").all() as Raw[]).map(hydrate);
  return rows.filter((p) => isDue(p, now)).sort((a, b) => (a.scheduled_at ?? "").localeCompare(b.scheduled_at ?? ""));
}

export function markPublishing(db: Db, id: string, containerId: string, now = new Date()): void {
  db.prepare("UPDATE posts SET status='publishing', ig_container_id=?, updated_at=? WHERE id=?").run(containerId, now.toISOString(), id);
}
export function markPublished(db: Db, id: string, igMediaId: string, permalink: string | null, now = new Date()): void {
  db.prepare("UPDATE posts SET status='published', ig_media_id=?, permalink=?, published_at=?, error=NULL, updated_at=? WHERE id=?").run(igMediaId, permalink, now.toISOString(), now.toISOString(), id);
}
/** retry=true keeps the post scheduled (the scheduler tries again); false moves it to failed. */
export function markFailed(db: Db, id: string, error: string, retry: boolean, now = new Date()): void {
  db.prepare("UPDATE posts SET status=?, attempts=attempts+1, error=?, ig_container_id=NULL, updated_at=? WHERE id=?").run(retry ? "scheduled" : "failed", error, now.toISOString(), id);
}
