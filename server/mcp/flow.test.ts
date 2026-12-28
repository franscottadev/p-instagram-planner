import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { openDb } from "../db.ts";
import { createApp, type Ctx } from "../app.ts";
import type { Answers } from "../../core/wizard-spec.ts";
import { DEFAULT_BRAND } from "../../core/brand.ts";
import { DEFAULT_CONFIG } from "../../core/config.ts";
import { TOOLS } from "../../core/mcp/tool-specs.ts";
import { fakeMp4 } from "../../core/video-fixture.ts";
import { Workspace } from "./workspace.ts";
import type { McpCtx } from "./routes.ts";
import { exampleIds } from "./templates.ts";
import type { RenderJob } from "../renderer.ts";

const NOW = new Date("2026-12-17T12:00:00Z");
process.env.PLANNER_MEDIA_DIR = mkdtempSync(join(tmpdir(), "flow-media-"));

function setup(opts: { configured?: boolean; update?: McpCtx["update"]; updates?: Ctx["updates"]; version?: Ctx["version"]; templates?: boolean; answers?: Answers } = {}) {
  const base = mkdtempSync(join(tmpdir(), "flow-"));
  const root = join(base, "home");
  mkdirSync(root);
  const ws = new Workspace(root, join(base, "historial"));
  ws.ensure();
  if (opts.templates !== false) for (const id of exampleIds("starter-templates")) ws.addTemplate("starter-templates", id);
  const jobs: RenderJob[] = [];
  const written: Record<string, string>[] = [];
  let configured = opts.configured ?? true;
  const ctx: Ctx = {
    db: openDb(":memory:"), port: 4358, helpDir: "docs/ayuda", isConfigured: () => configured, readConfig: () => DEFAULT_CONFIG, writeConfig() {},
    writeFiles: (f) => { written.push(f); configured = true; }, readAnswers: () => opts.answers ?? null, saveLogo: () => "x", host: () => null, scheduler: { running: false, lastTick: null }, now: () => NOW,
    updates: opts.updates, version: opts.version,
    mcp: {
      ws, update: opts.update, examplesDir: "starter-templates", previewDir: join(base, "previews"), loadCatalog: async () => ({ items: [], skipped: 0, source: "test" }),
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
  assert.match((await t.tool("get_brand")).content, /portada «Portada» \(post\)/);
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

test("gallery: every starter template is listed and drawn once per version", async () => {
  const { root, req, json, jobs, done } = setup();
  const list = await json(req("/api/templates"));
  assert.equal(list.canRender, true);
  assert.equal(list.templates.length, 9);
  for (const t of list.templates) assert.equal(t.problem, undefined, `${t.id}: ${t.problem}`);
  for (const t of list.templates) assert.equal((await req(`/api/templates/${t.id}/preview.jpg`)).status, 200, t.id);
  assert.equal(jobs.length, 9);
  await req("/api/templates/portada/preview.jpg");
  assert.equal(jobs.length, 9, "cached");
  mkdirSync(join(root, "config"), { recursive: true });
  writeFileSync(join(root, "config", "brand.json"), JSON.stringify({ colors: { primary: "#000000", accent: "#000000", background: "#ffffff", text: "#000000" }, font: "Inter" }));
  await req("/api/templates/portada/preview.jpg");
  assert.equal(jobs.length, 10, "a brand change draws it again");
  assert.equal((await req("/api/templates/no-existe/preview.jpg")).status, 404);
  assert.equal((await req("/api/templates/..%2Fconfig/preview.jpg")).status, 404);
  done();
});

test("gallery: a broken template is shown with its problem", async () => {
  const { root, req, json, done } = setup();
  mkdirSync(join(root, "plantillas", "rota"));
  writeFileSync(join(root, "plantillas", "rota", "plantilla.json"), "{");
  const rota = (await json(req("/api/templates"))).templates.find((t: { id: string }) => t.id === "rota");
  assert.match(rota.problem, /JSON/);
  done();
});

test("update_app only proposes: nothing runs until the card is accepted", async () => {
  let started = 0;
  let changes: string[] = [];
  const t = setup({ update: { check: async () => ({ current: "a", latest: "b", changes }), start: () => { started++; }, last: () => null } });
  assert.match((await t.tool("update_app")).content, /última versión/);
  changes = ["arregla algo"];
  const r = await t.tool("update_app");
  assert.ok(r.proposalId, r.content);
  assert.equal(started, 0);
  assert.equal((await t.req(`/api/proposals/${r.proposalId}/accept`, {})).status, 200);
  assert.equal(started, 1);
  t.done();
});

test("without the desktop app there is nothing to update from here", async () => {
  const t = setup();
  assert.match((await t.tool("update_app")).content, /npm run update/);
  assert.equal((await t.req("/api/update", {})).status, 409);
  assert.equal((await t.json(t.req("/api/state"))).update, null);
  t.done();
});

test("the footer gets the version; checking on demand reports what it found", async () => {
  let found: { changes: string[] } | null = null;
  let error = "";
  const t = setup({
    version: () => ({ hash: "abc1234", date: "2026-12-28", checkedAt: null }),
    updates: { available: () => found, check: async () => (error ? { error } : {}), start: async () => ({}) },
  });
  assert.deepEqual((await t.json(t.req("/api/state"))).app, { hash: "abc1234", date: "2026-12-28", checkedAt: null, canCheck: true });
  assert.equal((await t.json(t.req("/api/update/check", {}))).upToDate, true);
  found = { changes: ["algo"] };
  assert.equal((await t.json(t.req("/api/update/check", {}))).upToDate, false);
  error = "sin red";
  assert.equal((await t.req("/api/update/check", {})).status, 409);
  t.done();
});

test("example templates are offered, not installed; the person adds and removes them", async () => {
  const t = setup({ templates: false });
  const list = () => t.json(t.req("/api/templates"));
  assert.deepEqual((await list()).templates, []);
  assert.equal((await list()).examples.length, 9);
  assert.match((await t.tool("get_brand")).content, /no agregó ni creó ninguna[\s\S]*DE EJEMPLO[\s\S]*«Portada»/);
  assert.equal((await t.req("/api/templates/examples/portada/preview.jpg")).status, 200);
  assert.equal((await t.req("/api/templates/examples/portada/add", {})).status, 200);
  assert.equal((await t.req("/api/templates/examples/portada/add", {})).status, 409);
  assert.equal((await t.req("/api/templates/examples/..%2Fx/add", {})).status, 404);
  const after = await list();
  assert.deepEqual(after.templates.map((x: any) => [x.id, x.factory]), [["portada", true]]);
  assert.equal(after.examples.length, 8);
  writeFileSync(join(t.root, "plantillas", "portada", "style.css"), "/* mío */");
  assert.equal((await t.req("/api/templates/portada/remove", {})).status, 200);
  assert.deepEqual((await list()).templates, []);
  const kept = join(t.base, "historial", "plantillas-quitadas");
  assert.equal(readFileSync(join(kept, readdirSync(kept)[0], "style.css"), "utf8"), "/* mío */");
  assert.equal((await t.req("/api/templates/mia/remove", {})).status, 404);
  t.done();
});

test("style layers: global reaches every template, a template's own style wins over it", async () => {
  const t = setup();
  const first = await t.tool("style_save", { css: ":root{--color-primary:#0a5}" });
  assert.ok(!first.isError && !first.proposalId, first.content);
  assert.equal(first.images?.length, 3);
  await t.tool("fs_write", { path: "plantillas/portada/propio.css", content: ":root{--color-primary:#f00}" });
  t.jobs.length = 0;
  await t.tool("template_render", { id: "x", slides: [{ template: "portada", data: { titulo: "Hola" } }, { template: "lista", data: { titulo: "Pasos", puntos: ["uno"] } }] });
  const [portada, lista] = t.jobs.map((j) => j.html);
  assert.ok(portada.indexOf("h1 {") < portada.indexOf("#0a5") && portada.indexOf("#0a5") < portada.indexOf("#f00"));
  assert.ok(lista.includes("#0a5") && !lista.includes("#f00"));
  assert.match((await t.tool("get_brand")).content, /Estilo global: activo[\s\S]*Con estilo propio: portada/);

  // Another session: replacing it needs the person's click.
  const again = await t.json(t.req("/api/mcp/tool", { session: "session-9999", name: "style_save", input: { css: ":root{--color-primary:#00f}" } }));
  assert.ok(again.proposalId, again.content);
  assert.match(readFileSync(join(t.root, "plantillas", "global.css"), "utf8"), /#0a5/);
  assert.equal((await t.req(`/api/proposals/${again.proposalId}/accept`, {})).status, 200);
  assert.match(readFileSync(join(t.root, "plantillas", "global.css"), "utf8"), /#00f/);

  assert.ok((await t.tool("style_save", { css: "body{background:url(https://example.com/x.png)}" })).isError);
  const list = await t.json(t.req("/api/templates"));
  assert.equal(list.globalStyle, true);
  assert.equal(list.templates.find((x: any) => x.id === "portada").own, true);
  assert.equal((await t.req("/api/templates/portada/own-style/remove", {})).status, 200);
  assert.equal((await t.req("/api/styles/global/remove", {})).status, 200);
  assert.equal((await t.req("/api/styles/global/remove", {})).status, 404);
  assert.equal(readdirSync(join(t.base, "historial", "estilos-quitados")).length, 2);
  t.done();
});

test("the brand is saved on its own: only brand.json and the brand answers", async () => {
  const t = setup({ answers: { name: "Negocio", colorPrimary: "#111111" } });
  writeFileSync(join(t.root, "config", "brand.json"), JSON.stringify({ ...DEFAULT_BRAND, logo: "config/brand/logo.png" }));
  const { brand } = await t.json(t.req("/api/brand"));
  assert.equal(brand.logo, "config/brand/logo.png");
  const next = { ...brand, colors: { ...brand.colors, primary: "#00aa55" }, font: "Lora" };
  assert.equal((await t.req("/api/brand", next, "PUT")).status, 200);
  assert.deepEqual(Object.keys(t.written[0]).sort(), ["config/answers.json", "config/brand.json"]);
  assert.equal(JSON.parse(t.written[0]["config/brand.json"]).logo, "config/brand/logo.png");
  const answers = JSON.parse(t.written[0]["config/answers.json"]);
  assert.deepEqual([answers.name, answers.colorPrimary, answers.font], ["Negocio", "#00aa55", "Lora"]);
  for (const bad of [{ ...next, font: "Comic" }, { ...next, colors: { ...next.colors, text: "url(x)" } }, { ...next, logo: "../.env" }, null]) assert.equal((await t.req("/api/brand", bad, "PUT")).status, 422);
  assert.equal(t.written.length, 1);
  t.done();
});

test("brand preview draws a sample carousel with colours that are not saved", async () => {
  const t = setup();
  const draft = { ...DEFAULT_BRAND, colors: { ...DEFAULT_BRAND.colors, primary: "#00aa55" } };
  const r = await t.json(t.req("/api/brand/preview", draft));
  assert.equal(r.slides.length, 3);
  assert.match(t.jobs[0].html, /#00aa55/);
  assert.equal(t.written.length, 0);
  assert.equal((await t.req("/api/brand/preview", { ...draft, font: "Comic" })).status, 422);
  t.done();
});
