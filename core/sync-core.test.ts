import test from "node:test";
import assert from "node:assert/strict";
import { isNotFound, missingCandidates, type PublishedRef } from "./sync-core.ts";

const p = (n: string, at: string): PublishedRef => ({ id: `post-${n}`, ig_media_id: n, published_at: at });
const real = "Instagram API Error (IGApiException, code 100): Unsupported get request. Object with ID '1' does not exist, cannot be loaded due to missing permissions, or does not support this operation";

test("isNotFound matches only the 'does not exist' answer", () => {
  assert.equal(isNotFound(real), true);
  assert.equal(isNotFound("Instagram API Error (code 190): token expired"), false);
  assert.equal(isNotFound("fetch failed"), false);
  assert.equal(isNotFound(null), false);
});

test("the 2026-11-22 case: one post listed, one missing", () => {
  const out = missingCandidates(
    [p("968", "2026-11-22T14:36:13Z"), p("013", "2026-11-22T16:47:23Z")],
    { items: [{ id: "013", timestamp: "2026-11-22T16:47:19+0000" }], hasMore: false },
  );
  assert.deepEqual(out.map((x) => x.ig_media_id), ["968"]);
});

test("an empty account flags everything when the list is complete, nothing when it is not", () => {
  const posts = [p("1", "2026-11-22T10:00:00Z")];
  assert.equal(missingCandidates(posts, { items: [], hasMore: false }).length, 1);
  assert.equal(missingCandidates(posts, { items: [], hasMore: true }).length, 0);
});

test("with more pages, posts older than the oldest listed one are never flagged", () => {
  const listed = { items: [{ id: "new", timestamp: "2026-11-20T10:00:00+0000" }], hasMore: true };
  assert.equal(missingCandidates([p("old", "2026-11-01T10:00:00Z")], listed).length, 0);
  assert.equal(missingCandidates([p("recent-gone", "2026-11-21T10:00:00Z")], listed).length, 1);
});

test("stories are never flagged as deleted", () => {
  const story = { id: "s", ig_media_id: "9", published_at: "2026-11-30T12:00:00Z", kind: "story" };
  assert.deepEqual(missingCandidates([story], { items: [], hasMore: false }), []);
});
