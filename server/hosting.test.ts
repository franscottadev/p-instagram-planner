import test from "node:test";
import assert from "node:assert/strict";
import { hostMedia, unhostMedia, NO_HOST_MESSAGE } from "./hosting.ts";
import type { MediaHost } from "../adapters/media-host/types.ts";
import type { MediaItem } from "../core/post-core.ts";
import { sanitizeMedia, mediaSrc, needsHosting } from "../core/post-core.ts";

const read = (p: string) => (p.includes("gone") ? null : { bytes: Buffer.from("x"), mime: "image/jpeg" });
const fakeHost = (log: string[]): MediaHost => ({ name: "fake", async upload() { log.push("up"); return { url: `https://cdn.test/${log.length}.jpg`, publicId: `id${log.length}` }; }, async remove(m) { log.push(`rm:${m.publicId}`); } });
const P1 = "media/aaaaaaaa-0000-0000-0000-000000000001.jpg";

test("only the files without a public URL are uploaded", async () => {
  const log: string[] = [];
  const media: MediaItem[] = [{ url: "https://old.test/a.jpg", type: "image" }, { path: P1, type: "image" }];
  const r = (await hostMedia(media, fakeHost(log), read)) as MediaItem[];
  assert.deepEqual(log, ["up"]);
  assert.equal(r[0].url, "https://old.test/a.jpg");
  assert.equal(r[1].path, P1);
  assert.match(r[1].url!, /^https:\/\/cdn\.test\//);
  assert.equal(r[1].hostId, "id1");
});

test("nothing to upload means no host is needed; otherwise a missing host or file is explained", async () => {
  const done: MediaItem[] = [{ url: "https://old.test/a.jpg", type: "image" }];
  assert.equal(await hostMedia(done, null, read), done);
  assert.deepEqual(await hostMedia([{ path: P1, type: "image" }], null, read), { error: NO_HOST_MESSAGE });
  assert.match(((await hostMedia([{ path: "media/gone0000-0000.jpg", type: "image" }], fakeHost([]), read)) as { error: string }).error, /Falta un archivo/);
  const failing: MediaHost = { name: "f", async upload() { throw new Error("sin red"); } };
  assert.match(((await hostMedia([{ path: P1, type: "image" }], failing, read)) as { error: string }).error, /sin red/);
});

test("after publishing, host copies are removed but the local file stays; media without a host id is left alone", async () => {
  const log: string[] = [];
  const out = await unhostMedia([{ path: P1, url: "https://cdn.test/1.jpg", hostId: "id1", type: "image" }, { url: "https://old.test/a.jpg", type: "image" }], fakeHost(log));
  assert.deepEqual(log, ["rm:id1"]);
  assert.deepEqual(out[0], { path: P1, type: "image" });
  assert.equal(out[1].url, "https://old.test/a.jpg");
  const stubborn: MediaHost = { name: "s", async upload() { return { url: "x" }; }, async remove() { throw new Error("no"); } };
  assert.equal((await unhostMedia([{ path: P1, url: "https://cdn.test/1.jpg", hostId: "i", type: "image" }], stubborn))[0].url, "https://cdn.test/1.jpg");
});

test("media items accept a local path or a URL, reject anything else, and know where to be shown from", () => {
  const ok = sanitizeMedia([{ path: P1, type: "image", w: 1080, h: 1350 }, { url: "https://x.test/a.jpg", type: "video" }, { path: "../etc/passwd", type: "image" }, { path: "media/../x.jpg", type: "image" }, { url: "http://x.test/a.jpg", type: "image" }, { type: "image" }, { path: P1, type: "gif" }]);
  assert.equal(ok.length, 2);
  assert.equal(mediaSrc(ok[0]), `/api/media/file/${P1.slice(6)}`);
  assert.equal(mediaSrc(ok[1]), "https://x.test/a.jpg");
  assert.equal(needsHosting(ok), true);
  assert.equal(needsHosting([ok[1]]), false);
});
