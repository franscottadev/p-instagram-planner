import test from "node:test";
import assert from "node:assert/strict";
import { probeVideo, videoProblems } from "./video.ts";
import { fakeMp4 } from "./video-fixture.ts";

test("duration and size come from the file boxes, rotation included", () => {
  assert.deepEqual(probeVideo(fakeMp4(12, 1080, 1920)), { seconds: 12, width: 1080, height: 1920 });
  assert.deepEqual(probeVideo(fakeMp4(5, 1920, 1080, true)), { seconds: 5, width: 1080, height: 1920 });
  assert.equal(probeVideo(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9])), null);
});

test("limits per kind", () => {
  assert.deepEqual(videoProblems({ seconds: 30, width: 1080, height: 1920 }, "reel"), { errors: [], tips: [] });
  assert.equal(videoProblems({ seconds: 75, width: 1080, height: 1920 }, "story").errors.length, 1);
  assert.equal(videoProblems({ seconds: 2, width: 1080, height: 1080 }, "reel").tips.length, 1);
});
