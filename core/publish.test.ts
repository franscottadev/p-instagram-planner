import test from "node:test";
import assert from "node:assert/strict";
import { publishPost, type IgClient, type PostToPublish } from "./publish.ts";
import { captionForApi, extractId, extractStatusCode, isDue } from "./rules.ts";
import { extractPermalink } from "./rules.ts";

const img = { url: "https://x/a.jpg", type: "image" as const };
const base: PostToPublish = { id: "p1", kind: "image", caption: "Hola", hashtags: ["padel"], media: [img], ig_container_id: null, attempts: 0 };

function fake(over: Partial<IgClient> = {}) {
  const calls: string[] = [];
  const ig: IgClient = {
    createContainer: async (a) => (calls.push(`create:${a.item ? "item" : a.children ? "parent" : a.reel ? "reel" : "single"}`), `c${calls.length}`),
    status: async () => "FINISHED",
    publish: async (c) => (calls.push(`publish:${c}`), "m1"),
    ...over,
  };
  return { ig, calls };
}

test("image: create, finished, publish with plain hashtag", async () => {
  let caption = "";
  const { ig, calls } = fake({ createContainer: async (a) => ((caption = a.caption ?? ""), "c1") });
  assert.deepEqual(await publishPost(base, ig), { state: "published", igMediaId: "m1" });
  assert.equal(caption, "Hola\n\n#padel");
  assert.deepEqual(calls, ["publish:c1"]);
});

test("reel still processing returns the container to resume later", async () => {
  const { ig } = fake({ status: async () => "IN_PROGRESS" });
  assert.deepEqual(await publishPost({ ...base, kind: "reel", media: [{ url: "v", type: "video" }] }, ig), { state: "processing", containerId: "c1" });
});

test("resume skips container creation", async () => {
  const { ig, calls } = fake();
  await publishPost({ ...base, ig_container_id: "old" }, ig);
  assert.deepEqual(calls, ["publish:old"]);
});

test("carousel creates children then parent", async () => {
  const { ig, calls } = fake();
  await publishPost({ ...base, kind: "carousel", media: [img, img] }, ig);
  assert.deepEqual(calls.slice(0, 3), ["create:item", "create:item", "create:parent"]);
});

test("story: one container, no caption, not a reel", async () => {
  const args: unknown[] = [];
  const { ig } = fake({ createContainer: async (a) => (args.push(a), "c1") });
  assert.deepEqual(await publishPost({ ...base, kind: "story" }, ig), { state: "published", igMediaId: "m1" });
  assert.deepEqual(args, [{ media: img, story: true }]);
});

test("invalid media never retries; API errors retry until the cap", async () => {
  const a = await publishPost({ ...base, media: [] }, fake().ig);
  assert.equal(a.state === "failed" && a.retry, false);
  const boom = fake({ createContainer: async () => { throw new Error("x"); } }).ig;
  const b = await publishPost(base, boom);
  assert.equal(b.state === "failed" && b.retry, true);
  const c = await publishPost({ ...base, attempts: 2 }, boom);
  assert.equal(c.state === "failed" && c.retry, false);
});

test("instagram ERROR status fails", async () => {
  const r = await publishPost(base, fake({ status: async () => "ERROR" }).ig);
  assert.equal(r.state, "failed");
});

test("isDue: scheduled in the past, resume window, attempts cap", () => {
  const now = new Date("2026-11-22T12:00:00Z");
  const p = { status: "scheduled", scheduled_at: "2026-11-22T11:59:00Z", ig_container_id: null, updated_at: "2026-11-22T10:00:00Z", attempts: 0 };
  assert.equal(isDue(p, now), true);
  assert.equal(isDue({ ...p, scheduled_at: "2026-11-22T12:01:00Z" }, now), false);
  assert.equal(isDue({ ...p, attempts: 3 }, now), false);
  assert.equal(isDue({ ...p, status: "publishing", ig_container_id: "c", updated_at: "2026-11-22T11:59:30Z" }, now), false);
  assert.equal(isDue({ ...p, status: "publishing", ig_container_id: "c", updated_at: "2026-11-22T11:57:00Z" }, now), true);
  assert.equal(isDue({ ...p, status: "draft" }, now), false);
});

test("response readers", () => {
  assert.equal(extractId({ id: "123" }), "123");
  assert.equal(extractId('{"data":{"id":456}}'), "456");
  assert.equal(extractId("nope"), null);
  assert.equal(extractStatusCode({ data: { status_code: "finished" } }), "FINISHED");
  assert.equal(captionForApi("#a #b"), "#a #b");
});

test("permalink: only an instagram.com https link, at any nesting", () => {
  assert.equal(extractPermalink({ data: JSON.stringify({ permalink: "https://www.instagram.com/p/abc/" }) }), "https://www.instagram.com/p/abc/");
  assert.equal(extractPermalink({ permalink: "https://instagram.com.evil.test/p/abc/" }), null);
  assert.equal(extractPermalink({ id: "1" }), null);
});
