import test from "node:test";
import assert from "node:assert/strict";
import { openDb } from "./db.ts";
import { createPost, duePosts, getPost, listPosts, markFailed, markPublished, markPublishing, removePost, schedulePost, unschedulePost, updatePost } from "./posts.ts";
import type { NewPost } from "../core/post-core.ts";

const img = (u = "https://x.test/a.jpg") => ({ url: u, type: "image" as const });
const base = (over: Partial<NewPost> = {}): NewPost => ({ kind: "image", caption: "hola", hashtags: ["a"], media: [img()], productSlugs: [], plannedDate: null, notes: "", ...over });
const past = new Date("2026-12-01T10:00:00Z");
const now = new Date("2026-12-01T12:00:00Z");

test("create a draft, read it back, schedule and unschedule", () => {
  const db = openDb(":memory:");
  const r = createPost(db, base());
  assert.ok("id" in r);
  const id = (r as { id: string }).id;
  assert.equal(getPost(db, id)?.status, "draft");
  assert.deepEqual(getPost(db, id)?.hashtags, ["a"]);
  assert.deepEqual(schedulePost(db, id, now), { ok: true });
  assert.equal(getPost(db, id)?.status, "scheduled");
  assert.deepEqual(unschedulePost(db, id), { ok: true });
  assert.equal(getPost(db, id)?.scheduled_at, null);
});

test("scheduling needs valid media for the kind", () => {
  const db = openDb(":memory:");
  const { id } = createPost(db, base({ kind: "carousel" })) as { id: string };
  assert.match((schedulePost(db, id, now) as { error: string }).error, /carrusel/);
  assert.match((createPost(db, base({ kind: "reel" }), "ui", now) as { error: string }).error, /reel/);
});

test("due posts follow isDue; publish lifecycle", () => {
  const db = openDb(":memory:");
  const { id } = createPost(db, base(), "ui", past, new Date("2026-11-30T00:00:00Z")) as { id: string };
  assert.equal(duePosts(db, now).length, 1);
  assert.equal(duePosts(db, new Date("2026-12-01T09:00:00Z")).length, 0);
  markFailed(db, id, "boom", true);
  assert.equal(getPost(db, id)?.status, "scheduled");
  assert.equal(getPost(db, id)?.attempts, 1);
  markPublishing(db, id, "c1");
  assert.equal(getPost(db, id)?.ig_container_id, "c1");
  markPublished(db, id, "m1", "https://www.instagram.com/p/x/", now);
  const p = getPost(db, id);
  assert.equal(p?.status, "published");
  assert.equal(duePosts(db, now).length, 0);
});

test("a published post cannot be edited; removing it hides first, then deletes", () => {
  const db = openDb(":memory:");
  const { id } = createPost(db, base(), "ui", past, new Date("2026-11-30T00:00:00Z")) as { id: string };
  markPublished(db, id, "m1", null, now);
  assert.match((updatePost(db, id, base()) as { error: string }).error, /publicado/);
  assert.deepEqual(removePost(db, id), { ok: true, mode: "soft" });
  assert.equal(listPosts(db).length, 0);
  assert.equal(listPosts(db, { includeRemoved: true }).length, 1);
  assert.deepEqual(removePost(db, id), { ok: true, mode: "delete" });
  assert.equal(getPost(db, id), null);
});

test("list filters by status and range", () => {
  const db = openDb(":memory:");
  createPost(db, base(), "ui", new Date("2026-12-05T10:00:00Z"), new Date("2026-12-01T00:00:00Z"));
  createPost(db, base());
  assert.equal(listPosts(db, { status: "scheduled" }).length, 1);
  assert.equal(listPosts(db, { from: "2026-12-06T00:00:00Z" }).length, 0);
  assert.equal(listPosts(db, { from: "2026-12-05T00:00:00Z", to: "2026-12-06T00:00:00Z" }).length, 1);
});
