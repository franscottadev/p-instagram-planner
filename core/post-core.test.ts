import test from "node:test";
import assert from "node:assert/strict";
import { compareDrafts, parseNewPost, parseWhen, removeMode, sanitizeMedia, sanitizeSlugs, scheduleBlocker } from "./post-core.ts";

test("parseNewPost cleans fields and rejects bad kind or long text", () => {
  const ok = parseNewPost({ kind: "image", caption: "  Hola ", hashtags: ["#Padel", "padel"], media: [{ url: "https://x/a.jpg", type: "image" }, { url: "http://x", type: "image" }], productSlugs: ["bullpadel-vertex", "Bad Slug"] });
  assert.deepEqual(ok, { kind: "image", caption: "Hola", hashtags: ["padel"], media: [{ url: "https://x/a.jpg", type: "image" }], productSlugs: ["bullpadel-vertex"], plannedDate: null, notes: "" });
  assert.ok("error" in (parseNewPost({ kind: "video" }) as object));
  assert.ok(!("error" in parseNewPost({ kind: "story" })));
  assert.ok("error" in (parseNewPost({ kind: "image", caption: "x".repeat(2300) }) as object));
});

test("parseNewPost reads the potential date and the note", () => {
  const ok = parseNewPost({ kind: "image", plannedDate: "2026-12-03", notes: "  usar en verano " });
  assert.ok(!("error" in ok));
  assert.equal(ok.plannedDate, "2026-12-03");
  assert.equal(ok.notes, "usar en verano");
  const empty = parseNewPost({ kind: "image", plannedDate: "" });
  assert.ok(!("error" in empty));
  assert.equal(empty.plannedDate, null);
  for (const bad of ["2026-02-30", "2026-13-01", "3/12/2026", 20261203]) assert.ok("error" in parseNewPost({ kind: "image", plannedDate: bad }), String(bad));
  assert.ok("error" in parseNewPost({ kind: "image", notes: "x".repeat(2001) }));
});

test("compareDrafts: nearest potential date first, undated last, ties newest first", () => {
  const d = (id: string, planned_date: string | null, created_at: string) => ({ id, planned_date, created_at });
  const list = [d("undatedOld", null, "2026-11-01"), d("later", "2026-12-20", "2026-11-02"), d("soonOld", "2026-12-01", "2026-11-03"), d("undatedNew", null, "2026-11-05"), d("soonNew", "2026-12-01", "2026-11-04")];
  assert.deepEqual(list.sort(compareDrafts).map((p) => p.id), ["soonNew", "soonOld", "later", "undatedNew", "undatedOld"]);
});

test("sanitizers cap sizes", () => {
  assert.equal(sanitizeMedia(Array.from({ length: 15 }, () => ({ url: "https://x/a", type: "image" }))).length, 10);
  assert.equal(sanitizeSlugs(Array.from({ length: 15 }, (_, i) => `p${i}`)).length, 10);
});

test("parseWhen needs a future time", () => {
  const now = new Date("2026-11-22T12:00:00Z");
  assert.ok("error" in parseWhen("2026-11-22T12:00:30Z", now));
  assert.ok("error" in parseWhen("nope", now));
  assert.ok("when" in parseWhen("2026-11-22T13:00:00Z", now));
});

test("scheduleBlocker follows media rules", () => {
  assert.notEqual(scheduleBlocker({ kind: "carousel", media: [] }), null);
  assert.equal(scheduleBlocker({ kind: "image", media: [{ url: "https://x", type: "image" }] }), null);
});

test("removeMode per status", () => {
  for (const s of ["draft", "scheduled", "failed", "cancelled"]) assert.equal(removeMode(s), "delete");
  assert.equal(removeMode("published"), "soft");
  assert.equal(removeMode("published", true), "delete"); // already hidden: can go for good
  assert.equal(removeMode("publishing"), "blocked");
});

test("sanitizeMedia keeps valid dimensions and drops junk", () => {
  assert.deepEqual(sanitizeMedia([{ url: "https://x/a.jpg", type: "image", w: 1100, h: 579 }]), [{ url: "https://x/a.jpg", type: "image", w: 1100, h: 579 }]);
  assert.deepEqual(sanitizeMedia([{ url: "https://x/a.jpg", type: "image", w: -1, h: "x" }]), [{ url: "https://x/a.jpg", type: "image" }]);
});
