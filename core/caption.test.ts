import test from "node:test";
import assert from "node:assert/strict";
import { feedPreview, checkMedia, composeCaption, MAX_CAPTION, normalizeHashtags, parseCaptionDraft } from "./caption.ts";

test("normalizeHashtags strips symbols, accents, dupes and caps at 5", () => {
  assert.deepEqual(normalizeHashtags(["#Pádel", "padel", "Pala Nueva!", "a", "b", "c", "d"]), ["padel", "palanueva", "a", "b", "c"]);
  assert.deepEqual(normalizeHashtags("x"), []);
});

test("parseCaptionDraft reads fenced JSON and rejects junk", () => {
  const d = parseCaptionDraft('```json\n{"caption":" Hola ","hashtags":["#Padel"]}\n```');
  assert.deepEqual(d, { caption: "Hola", hashtags: ["padel"] });
  assert.equal(parseCaptionDraft("sin json"), null);
  assert.equal(parseCaptionDraft('{"caption":"  "}'), null);
});

test("composeCaption appends hashtags and stays within the limit", () => {
  assert.equal(composeCaption("Hola", ["padel"]), "Hola\n\n#padel");
  const long = composeCaption("x".repeat(3000), ["padel"]);
  assert.ok(long.length <= MAX_CAPTION && long.endsWith("#padel"));
});

test("checkMedia enforces per-kind counts", () => {
  const img = { url: "u", type: "image" as const };
  assert.equal(checkMedia("image", [img]), null);
  assert.notEqual(checkMedia("image", []), null);
  assert.notEqual(checkMedia("reel", [img]), null);
  assert.equal(checkMedia("carousel", [img, img]), null);
  assert.notEqual(checkMedia("carousel", [img]), null);
  assert.equal(checkMedia("story", [img]), null);
  assert.equal(checkMedia("story", [{ type: "video" }]), null);
  assert.notEqual(checkMedia("story", [img, img]), null);
});

test("feedPreview cuts long text at a word and keeps short text", () => {
  assert.deepEqual(feedPreview("Hola mundo"), { shown: "Hola mundo", truncated: false });
  const long = "palabra ".repeat(30).trim();
  const r = feedPreview(long, 125);
  assert.equal(r.truncated, true);
  assert.ok(r.shown.length <= 125 && r.shown.endsWith("palabra"));
});
