import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { openDb } from "../db.ts";
import { createApp, type Ctx } from "../app.ts";
import { DEFAULT_CONFIG } from "../../core/config.ts";
import { TOOLS } from "../../core/mcp/tool-specs.ts";
import { fakeMp4 } from "../../core/video-fixture.ts";
import { Workspace } from "./workspace.ts";
import type { RenderJob } from "../renderer.ts";

const NOW = new Date("2026-12-17T12:00:00Z");
process.env.PLANNER_MEDIA_DIR = mkdtempSync(join(tmpdir(), "flow-media-"));

function setup(opts: { configured?: boolean } = {}) {
  const base = mkdtempSync(join(tmpdir(), "flow-"));
  const root = join(base, "home");
  mkdirSync(root);
  const ws = new Workspace(root, join(base, "historial"));
  ws.ensure();
  ws.seedTemplates("starter-templates");
  const jobs: RenderJob[] = [];
  const written: Record<string, string>[] = [];
  let configured = opts.configured ?? true;
  const ctx: Ctx = {
    db: openDb(":memory:"), port: 4358, helpDir: "docs/ayuda", isConfigured: () => configured, readConfig: () => DEFAULT_CONFIG, writeConfig() {},
    writeFiles: (f) => { written.push(f); configured = true; }, readAnswers: () => null, saveLogo: () => "x", host: () => null, scheduler: { running: false, lastTick: null }, now: () => NOW,
    mcp: {
      ws, loadCatalog: async () => ({ items: [], skipped: 0, source: "test" }),
      renderer: { render: async (job) => { jobs.push(job); return { jpeg: await sharp({ create: { width: job.width, height: job.height, channels: 3, background: "#336" } }).jpeg().toBuffer(), warnings: [] }; } },
    },
  };
  const app = createApp(ctx);
  const req = (path: string, body?: unknown, method = body === undefined ? "GET" : "POST") => app.request(`http://127.0.0.1:4358${path}`, { method, body: body === undefined ? undefined : JSON.stringify(body), headers: { host: "127.0.0.1:4358", "content-type": "application/json" } });
  const json = async <T = any>(r: Response | Promise<Response>) => (await r).json() as Promise<T>;
  const tool = (name: string, input: unknown = {}) => json<{ content: string; isError?: boolean; proposalId?: string; images?: unknown[] }>(req("/api/mcp/tool", { session: "session-1234", name, input }));
  return { base, root, ws, req, json, tool, jobs, written, done: () => rmSync(base, { recursive: true, force: true }) };
}

test("template → render → card → draft in the calendar", async () => {
  const t = setup();
  assert.match((await t.tool("get_brand")).content, /portada \(post\)/);
  const r = await t.tool("template_render", { id: "consejos", slides: [{ template: "portada", data: { titulo: "Cinco consejos" } }, { template: "lista", data: { titulo: "Pasos", puntos: ["uno", "dos"] } }] });
  assert.ok(!r.isError, r.content);
  assert.equal(r.images?.length, 2);
  assert.match(t.jobs[1].html, /<li><span>dos<\/span><\/li>/);
  const card = await t.tool("create_draft", { kind: "carousel", caption: "Cinco consejos.", hashtags: ["consejos"], files: ["out/consejos/slide-1.jpg", "out/consejos/slide-2.jpg"] });
  assert.ok(card.proposalId, card.content);
  assert.deepEqual((await t.json(t.req("/api/posts"))).posts, []);
  assert.equal((await t.json(t.req("/api/state"))).cards, 1);
  assert.equal((await t.req(`/api/proposals/${card.proposalId}/accept`, {})).status, 200);
  const posts = (await t.json(t.req("/api/posts"))).posts;
  assert.equal(posts.length, 1);
  assert.equal(posts[0].status, "draft");
  assert.match((await t.tool("proposal_status")).content, new RegExp(posts[0].id));
  assert.equal((await t.req(`/api/proposals/${card.proposalId}/accept`, {})).status, 409);
  t.done();
});

test("no tool publishes or schedules by itself; rules are enforced before rendering", async () => {
  const t = setup();
  assert.ok(!TOOLS.some((x) => /publish/.test(x.name)));
  const r = await t.tool("template_render", { id: "a", slides: [{ template: "portada", data: { titulo: "Solo $ 500" } }] });
  assert.ok(r.isError);
  assert.equal(t.jobs.length, 0);
  assert.ok((await t.tool("template_render", { id: "a", slides: [{ template: "portada", data: { titulo: "x" } }, { template: "historia", data: { titulo: "y" } }] })).isError);
  t.done();
});

test("saving over a template the agent did not create needs a card", async () => {
  const t = setup();
  const manifest = { name: "N", format: "post", fields: { titulo: { type: "text" } } };
  const bad = await t.tool("template_save", { id: "nueva", manifest, html: "<script>x</script>", css: "" });
  assert.ok(bad.isError);
  assert.ok(!(await t.tool("template_save", { id: "nueva", manifest, html: "<h1>{{titulo}}</h1>", css: "h1{}" })).isError);
  assert.ok(!(await t.tool("template_save", { id: "nueva", manifest, html: "<h2>{{titulo}}</h2>", css: "h2{}" })).proposalId);
  const card = await t.tool("template_save", { id: "portada", manifest, html: "<h2>{{titulo}}</h2>", css: "" });
  assert.ok(card.proposalId);
  assert.doesNotMatch(readFileSync(join(t.root, "plantillas/portada/index.html"), "utf8"), /<h2>/);
  assert.equal((await t.req(`/api/proposals/${card.proposalId}/accept`, {})).status, 200);
  assert.match(readFileSync(join(t.root, "plantillas/portada/index.html"), "utf8"), /<h2>/);
  t.done();
});

test("an imported video becomes a reel draft", async () => {
  const t = setup();
  const file = join(t.base, "Mi Video.mp4");
  writeFileSync(file, fakeMp4(12, 1080, 1920));
  assert.match((await t.tool("import_media", { source: file })).content, /assets\/mi-video\.mp4/);
  assert.ok((await t.tool("import_media", { source: "relativa.mp4" })).isError);
  assert.ok((await t.tool("create_draft", { kind: "image", files: ["assets/mi-video.mp4"] })).isError);
  const card = await t.tool("create_draft", { kind: "reel", caption: "Mirá.", files: ["assets/mi-video.mp4"] });
  assert.equal((await t.req(`/api/proposals/${card.proposalId}/accept`, {})).status, 200);
  const [post] = (await t.json(t.req("/api/posts"))).posts;
  assert.equal(post.kind, "reel");
  assert.equal(post.media[0].type, "video");
  t.done();
});

test("a new business is set up directly; replacing it needs a card", async () => {
  const t = setup({ configured: false });
  assert.match((await t.tool("setup_business")).content, /Cómo se llama/);
  const answers = { name: "Café Sol", sector: "café", offer: "café", audience: "vecinos", goal: "comunidad", cta: "dm", tone: ["cercano"] };
  const first = await t.tool("setup_business", { answers });
  assert.ok(!first.isError && !first.proposalId, first.content);
  assert.equal(t.written.length, 1);
  assert.ok((await t.tool("setup_business", { answers })).proposalId);
  assert.equal(t.written.length, 1);
  t.done();
});

test("unknown tools and sessions are refused; a reject changes nothing", async () => {
  const t = setup();
  assert.equal((await t.req("/api/mcp/tool", { session: "x", name: "get_brand" })).status, 404);
  assert.equal((await t.req("/api/mcp/tool", { session: "session-1234", name: "publish" })).status, 404);
  await t.tool("fs_write", { path: "notas/a.md", content: "a" });
  const card = await t.tool("fs_delete", { path: "notas/a.md" });
  assert.equal((await t.req(`/api/proposals/${card.proposalId}/reject`, {})).status, 200);
  assert.ok(existsSync(join(t.root, "notas/a.md")));
  t.done();
});

test("get_guide serves the playbooks, and every link between them exists", async () => {
  const { ws, tool, done } = setup();
  ws.seedSkills("agent-skills");
  const list = (await tool("get_guide")).content;
  assert.match(list, /- reel: la persona pide un reel/);
  const names = [...list.matchAll(/^- ([a-z]+):/gm)].map((m) => m[1]);
  for (const name of names) {
    const guide = await tool("get_guide", { name });
    assert.ok(!guide.isError, name);
    for (const m of guide.content.matchAll(/\]\(([a-z]+)\.md\)/g)) assert.ok(names.includes(m[1]), `${name} links to ${m[1]}`);
  }
  assert.ok((await tool("get_guide", { name: "../config/voice" })).isError);
  done();
});
