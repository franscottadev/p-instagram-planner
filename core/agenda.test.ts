import test from "node:test";
import assert from "node:assert/strict";
import { buildAgenda, describePost, freeDays, hasInstagramLink, needsAttention, parseQuery, splitCaption, summarize, tabCounts, viewHref, type AgendaPost } from "./agenda.ts";
import { atLocal } from "./calendar.ts";
import { configure } from "./settings.ts";
configure({ timezone: "America/Argentina/Buenos_Aires", slots: ["09:00", "13:00", "20:00"] });

const now = new Date(atLocal("2026-12-02", "10:00")); // Wednesday
let n = 0;
const post = (over: Partial<AgendaPost> = {}): AgendaPost => ({
  id: `p${++n}`, kind: "image", status: "scheduled", caption: "", media: [], scheduled_at: null, published_at: null,
  updated_at: "2026-12-01T12:00:00.000Z", ig_media_id: null, ...over,
});
const on = (day: string, time: string, over: Partial<AgendaPost> = {}) => post({ scheduled_at: atLocal(day, time), ...over });
const ids = (rows: { type: string; post?: AgendaPost; posts?: AgendaPost[] }[]) => rows.map((r) => (r.post ? r.post.id : (r.posts ?? []).map((p) => p.id).join("+")));

test("query params fall back to defaults and build shareable links", () => {
  const q = parseQuery({ vista: "lista", estado: "nada", tipo: ["reels"] });
  assert.deepEqual(q, { vista: "lista", estado: "proximos", tipo: "todos", rango: "dia" });
  assert.equal(viewHref(q), "/?vista=lista&estado=proximos&tipo=todos&rango=dia");
  assert.equal(viewHref(q, { vista: "calendario" }), "/");
  assert.equal(viewHref(q, { vista: "calendario", rango: "mes" }), "/?vista=calendario&estado=proximos&tipo=todos&rango=mes");
});

test("tabs: failed and publishing are upcoming, cancelled sits with drafts", () => {
  const list = ["scheduled", "publishing", "failed", "published", "draft", "cancelled"].map((status) => post({ status }));
  assert.deepEqual(tabCounts(list), { proximos: 3, publicados: 1, borradores: 2 });
});

test("a scheduled post is late only well after its time", () => {
  const waiting = on("2026-12-02", "09:30");
  assert.equal(needsAttention(waiting, now), false);
  assert.equal(needsAttention(waiting, new Date(atLocal("2026-12-02", "09:59"))), false);
  assert.equal(needsAttention(waiting, new Date(atLocal("2026-12-02", "10:01"))), true);
  assert.equal(needsAttention(post({ status: "failed" }), now), true);
});

test("free days ignore stories and drafts, count published, and drop today after the last run", () => {
  const list = [
    on("2026-12-02", "09:00", { status: "published", published_at: atLocal("2026-12-02", "09:01") }),
    on("2026-12-03", "13:00", { kind: "story" }),
    on("2026-12-04", "13:00", { kind: "reel" }),
    on("2026-12-05", "13:00", { status: "failed" }),
  ];
  const free = freeDays(list, now);
  assert.equal(free.length, 12);
  assert.deepEqual(free.slice(0, 3), ["2026-12-03", "2026-12-05", "2026-12-06"]);
  assert.equal(freeDays([], new Date(atLocal("2026-12-02", "20:00")))[0], "2026-12-03");
});

test("summary: next post and two week counts", () => {
  const a = on("2026-12-03", "13:00", { kind: "carousel" });
  const list = [on("2026-12-04", "18:00", { kind: "story" }), a, on("2027-01-10", "13:00"), post({ status: "draft" })];
  const s = summarize(list, now);
  assert.equal(s.next?.id, a.id);
  assert.deepEqual([s.feed, s.stories], [1, 1]);
});

test("upcoming runs forward, shows free days and keeps late posts apart", () => {
  const late = on("2026-12-01", "13:00");
  const second = on("2026-12-03", "18:00", { kind: "story" });
  const first = on("2026-12-03", "13:00", { kind: "story" });
  const reel = on("2026-12-02", "13:00", { kind: "reel" });
  const list = [second, late, first, reel];
  const day = buildAgenda(list, { estado: "proximos", tipo: "todos", rango: "dia" }, now);
  assert.deepEqual(day.attention.map((p) => p.id), [late.id]);
  const days = day.sections[0].days;
  assert.equal(days[0].key, "2026-12-02");
  assert.deepEqual(ids(days[1].rows), [first.id, second.id]);
  assert.equal(days[1].free, true); // two stories, no feed post
  assert.deepEqual([days[2].key, days[2].rows.length, days[2].free], ["2026-12-04", 0, true]);

  const week = buildAgenda(list, { estado: "proximos", tipo: "todos", rango: "semana" }, now);
  assert.deepEqual(week.sections.map((s) => s.title), ["Semana del 30 de noviembre al 6 de diciembre", "Semana del 7 al 13 de diciembre", "Semana del 14 al 20 de diciembre"]);
  assert.deepEqual(ids(week.sections[0].days[1].rows), [`${first.id}+${second.id}`]);

  const filtered = buildAgenda(list, { estado: "proximos", tipo: "reels", rango: "mes" }, now);
  assert.deepEqual(filtered.sections.map((s) => s.title), ["Diciembre 2026"]);
  assert.deepEqual(filtered.sections[0].days.map((d) => [d.key, d.free]), [["2026-12-02", false]]);
});

test("published newest first by publication; drafts by last edit", () => {
  const old = on("2026-11-20", "13:00", { status: "published", published_at: atLocal("2026-11-20", "13:01") });
  const recent = on("2026-11-30", "13:00", { status: "published", published_at: atLocal("2026-11-30", "13:01") });
  const published = buildAgenda([old, recent], { estado: "publicados", tipo: "todos", rango: "dia" }, now);
  assert.deepEqual(published.sections[0].days.map((d) => d.key), ["2026-11-30", "2026-11-20"]);
  const a = post({ status: "draft", updated_at: "2026-11-28T12:00:00Z" });
  const b = post({ status: "draft", updated_at: "2026-12-01T12:00:00Z" });
  const drafts = buildAgenda([a, b], { estado: "borradores", tipo: "todos", rango: "dia" }, now);
  assert.deepEqual(drafts.sections[0].days.flatMap((d) => ids(d.rows)), [b.id, a.id]);
});

test("row text: product first, then first sentence; never '(sin texto)'", () => {
  assert.deepEqual(splitCaption("Llegaron las paletas. Mirá más\n\nEn la tienda"), { head: "Llegaron las paletas.", rest: "Mirá más En la tienda" });
  assert.deepEqual(describePost(post({ caption: "Hola. Chau", product_slugs: ["a", "b"] }), { a: "Bullpadel Vertex", b: "Adidas" }), { title: "Bullpadel Vertex +1", detail: "Hola. Chau" });
  assert.deepEqual(describePost(post({ kind: "reel" })), { title: "Reel sin texto", detail: "Sin archivo" });
  assert.deepEqual(describePost(post({ kind: "story", media: [{ url: "https://x/v.mp4", type: "video" }] })), { title: "Historia", detail: "Sin texto · video" });
});

test("Instagram link: published only; stories for a day", () => {
  const published_at = atLocal("2026-12-01", "09:00");
  assert.equal(hasInstagramLink(post({ status: "published", ig_media_id: "1", published_at }), now), true);
  assert.equal(hasInstagramLink(post({ status: "published", kind: "story", ig_media_id: "1", published_at }), now), false);
  assert.equal(hasInstagramLink(post({ ig_media_id: "1" }), now), false);
});
