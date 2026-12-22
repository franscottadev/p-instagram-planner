import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { toInstagramJpeg, prepareImage } from "./image-format.ts";
import { MAX_RATIO, MIN_RATIO, paddedSize, describeFit, carouselMismatch, ratioLabel } from "../core/image-fit.ts";

const img = (w: number, h: number) => sharp({ create: { width: w, height: h, channels: 3, background: { r: 10, g: 20, b: 30 } } }).png().toBuffer();
const ratioOf = async (buf: Buffer) => { const m = await sharp(buf).metadata(); return { r: (m.width as number) / (m.height as number), w: m.width as number, f: m.format }; };

test("paddedSize only adds border and lands inside the allowed range", () => {
  for (const [w, h] of [[1100, 424], [300, 1200], [1080, 1350], [2000, 500]] as const) {
    const t = paddedSize(w, h);
    assert.ok(t.width >= w && t.height >= h);
    assert.ok(t.width / t.height <= MAX_RATIO + 0.01 && t.width / t.height >= MIN_RATIO - 0.01, `${w}x${h}`);
  }
  assert.deepEqual(paddedSize(1080, 1350), { width: 1080, height: 1350 });
});

test("the real failing case: 1100x424 (ratio 2.59) becomes a valid JPEG", async () => {
  const out = await toInstagramJpeg(await img(1100, 424));
  const { r, f } = await ratioOf(out);
  assert.equal(f, "jpeg");
  assert.ok(r <= MAX_RATIO + 0.01 && r >= MIN_RATIO - 0.01, `ratio ${r}`);
});

test("tall and oversized images are fixed, valid ones are kept", async () => {
  const tall = await ratioOf(await toInstagramJpeg(await img(400, 1500)));
  assert.ok(tall.r >= MIN_RATIO - 0.01);
  const big = await ratioOf(await toInstagramJpeg(await img(3000, 3000)));
  assert.equal(big.w, 1440);
  const ok = await ratioOf(await toInstagramJpeg(await img(1080, 1350)));
  assert.ok(Math.abs(ok.r - 0.8) < 0.01 && ok.w === 1080);
});

test("describeFit: ok, padded, strong", () => {
  assert.equal(describeFit(1080, 1350).level, "ok");
  assert.equal(describeFit(1080, 1080).level, "ok");
  const slight = describeFit(1080, 560); // 1.93 -> tiny border
  assert.equal(slight.level, "padded");
  assert.match(slight.message as string, /arriba y abajo/);
  const wide = describeFit(1100, 424); // the real failing case
  assert.equal(wide.level, "strong");
  assert.match(wide.message as string, /2,59:1/);
  const tall = describeFit(400, 1500);
  assert.equal(tall.level, "strong");
  assert.match(tall.message as string, /a los costados/);
});

test("carouselMismatch only warns when slides differ", () => {
  assert.equal(carouselMismatch([{ w: 1080, h: 1350 }, { w: 1080, h: 1350 }]), null);
  assert.equal(carouselMismatch([{ w: 1080, h: 1350 }, { w: 1080, h: 1080 }]) !== null, true);
  assert.equal(carouselMismatch([{ w: 1080, h: 1350 }, {}]), null);
  assert.equal(ratioLabel(1080, 1350), "0,80:1");
});

test("prepareImage returns sizes and the message", async () => {
  const p = await prepareImage(await img(1100, 424));
  assert.deepEqual(p.original, { width: 1100, height: 424 });
  assert.ok(p.width / p.height <= 1.9 + 0.01);
  assert.equal(p.fit.level, "strong");
});

test("a story keeps its 9:16 ratio and only warns about other ratios", async () => {
  const ok = await prepareImage(await img(1080, 1920), { story: true });
  assert.deepEqual([ok.width, ok.height, ok.fit.level], [1080, 1920, "ok"]);
  const square = await prepareImage(await img(1000, 1000), { story: true });
  assert.deepEqual([square.width, square.height, square.fit.level], [1000, 1000, "padded"]);
});
