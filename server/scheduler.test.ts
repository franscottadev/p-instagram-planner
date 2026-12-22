import test from "node:test";
import assert from "node:assert/strict";
import { openDb } from "./db.ts";
import { createPost, getPost } from "./posts.ts";
import { tick, LOST_MESSAGE } from "./scheduler.ts";
import type { IgClient } from "../core/publish.ts";
import type { NewPost } from "../core/post-core.ts";

const post: NewPost = { kind: "image", caption: "hola", hashtags: [], media: [{ url: "https://x.test/a.jpg", type: "image" }], productSlugs: [], plannedDate: null, notes: "" };
const fakeIg = (status = "FINISHED", log: string[] = []): IgClient & { permalink(id: string): Promise<string> } => ({
  async createContainer() { log.push("create"); return "c1"; },
  async status() { return status; },
  async publish() { log.push("publish"); return "m1"; },
  async permalink() { return "https://www.instagram.com/p/abc/"; },
});
const make = (at: string) => { const db = openDb(":memory:"); const { id } = createPost(db, post, "ui", new Date(at), new Date("2026-11-01T00:00:00Z")) as { id: string }; return { db, id }; };

test("publishes a due post and stores id and permalink", async () => {
  const { db, id } = make("2026-12-01T10:00:00Z");
  const r = await tick(db, fakeIg(), { publishEnabled: true, now: new Date("2026-12-01T10:01:00Z") });
  assert.deepEqual(r.published, [id]);
  assert.equal(getPost(db, id)?.status, "published");
  assert.equal(getPost(db, id)?.permalink, "https://www.instagram.com/p/abc/");
});

test("does nothing when publishing is off, and nothing is due before its time", async () => {
  const { db, id } = make("2026-12-01T10:00:00Z");
  assert.equal((await tick(db, fakeIg(), { publishEnabled: false, now: new Date("2026-12-01T11:00:00Z") })).skipped, true);
  assert.equal(getPost(db, id)?.status, "scheduled");
  assert.equal((await tick(db, fakeIg(), { publishEnabled: true, now: new Date("2026-12-01T09:00:00Z") })).published.length, 0);
});

test("a post missed by more than the grace window is flagged, not published late", async () => {
  const { db, id } = make("2026-12-01T10:00:00Z");
  const log: string[] = [];
  const r = await tick(db, fakeIg("FINISHED", log), { publishEnabled: true, now: new Date("2026-12-01T14:00:00Z") });
  assert.deepEqual(r.lost, [id]);
  assert.equal(getPost(db, id)?.status, "failed");
  assert.equal(getPost(db, id)?.error, LOST_MESSAGE);
  assert.deepEqual(log, []);
});

test("a reel still processing is resumed on the next pass, even past the grace window", async () => {
  const { db, id } = make("2026-12-01T10:00:00Z");
  const r1 = await tick(db, fakeIg("IN_PROGRESS"), { publishEnabled: true, now: new Date("2026-12-01T10:01:00Z") });
  assert.deepEqual(r1.processing, [id]);
  const r2 = await tick(db, fakeIg("FINISHED"), { publishEnabled: true, now: new Date("2026-12-01T13:00:00Z") });
  assert.deepEqual(r2.published, [id]);
});

test("API errors retry (stay scheduled) then fail after the attempt cap", async () => {
  const { db, id } = make("2026-12-01T10:00:00Z");
  const bad: IgClient = { async createContainer() { throw new Error("boom"); }, async status() { return null; }, async publish() { return ""; } };
  for (let i = 0; i < 3; i++) await tick(db, bad, { publishEnabled: true, now: new Date("2026-12-01T10:01:00Z") });
  assert.equal(getPost(db, id)?.status, "failed");
  assert.equal(getPost(db, id)?.attempts, 3);
});

const localPost: NewPost = { ...post, media: [{ path: "media/11111111-aaaa-bbbb-cccc-222222222222.jpg", type: "image" }] };
const makeLocal = () => { const db = openDb(":memory:"); const { id } = createPost(db, localPost, "ui", new Date("2026-12-01T10:00:00Z"), new Date("2026-11-01T00:00:00Z")) as { id: string }; return { db, id }; };

test("local files are uploaded just before publishing, saved on the post, and the host copy is deleted afterwards", async () => {
  const { db, id } = makeLocal();
  const log: string[] = [];
  const r = await tick(db, fakeIg("FINISHED", log), {
    publishEnabled: true, now: new Date("2026-12-01T10:01:00Z"),
    host: async (m) => { log.push("host"); return m.map((x) => ({ ...x, url: "https://cdn.test/a.jpg", hostId: "pid" })); },
    unhost: async (m) => { log.push("unhost"); return m.map(({ url: _u, hostId: _h, ...rest }) => rest); },
  });
  assert.deepEqual(r.published, [id]);
  assert.deepEqual(log, ["host", "create", "publish", "unhost"]);
  const media = getPost(db, id)!.media;
  assert.equal(media[0].url, undefined, "the public copy is gone");
  assert.ok(media[0].path, "the local file stays");
});

test("a post whose files cannot be hosted fails with a clear message instead of reaching Instagram", async () => {
  const { db, id } = makeLocal();
  const log: string[] = [];
  const r = await tick(db, fakeIg("FINISHED", log), { publishEnabled: true, now: new Date("2026-12-01T10:01:00Z"), host: async () => ({ error: "Conectá el hosting." }) });
  assert.deepEqual(r.failed, [id]);
  assert.deepEqual(log, []);
  assert.match(getPost(db, id)!.error ?? "", /hosting/);
  // Without any host function the missing URL is still caught.
  const b = makeLocal();
  assert.deepEqual((await tick(b.db, fakeIg(), { publishEnabled: true, now: new Date("2026-12-01T10:01:00Z") })).failed, [b.id]);
});
