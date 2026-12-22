import test from "node:test";
import assert from "node:assert/strict";
import { openDb } from "./db.ts";
import { createApp, type Ctx } from "./app.ts";
import { DEFAULT_CONFIG } from "../core/config.ts";

const written: string[] = [];
const ctx = (): Ctx => ({ db: openDb(":memory:"), port: 4358, helpDir: "docs/ayuda", isConfigured: () => false, readConfig: () => DEFAULT_CONFIG, writeConfig() {}, writeFiles(f) { written.push(...Object.keys(f)); }, readAnswers: () => null, saveLogo: () => "config/brand/logo.png", host: () => null, scheduler: { running: true, lastTick: null }, now: () => new Date("2026-12-01T12:00:00Z") });
const req = (app: ReturnType<typeof createApp>, path: string, init: RequestInit & { origin?: string } = {}) =>
  app.request(`http://127.0.0.1:4358${path}`, { ...init, headers: { host: "127.0.0.1:4358", "content-type": "application/json", ...(init.origin ? { origin: init.origin } : {}), ...(init.headers as object) } });
const body = { kind: "image", caption: "hola", hashtags: ["a"], media: [{ url: "https://x.test/a.jpg", type: "image" }] };

test("draft lifecycle through the API", async () => {
  const app = createApp(ctx());
  const created = await (await req(app, "/api/posts", { method: "POST", body: JSON.stringify(body) })).json() as { id: string; status: string };
  assert.equal(created.status, "draft");
  assert.equal((await req(app, `/api/posts/${created.id}/schedule`, { method: "POST", body: JSON.stringify({ when: "2026-12-02T10:00:00Z" }) })).status, 200);
  assert.equal((await req(app, `/api/posts/${created.id}/schedule`, { method: "POST", body: JSON.stringify({ when: "2026-11-01T10:00:00Z" }) })).status, 422);
  const list = await (await req(app, "/api/posts?status=scheduled")).json() as { posts: unknown[] };
  assert.equal(list.posts.length, 1);
  assert.equal((await req(app, `/api/posts/${created.id}`, { method: "DELETE" })).status, 200);
});

test("rejects foreign hosts and foreign origins", async () => {
  const app = createApp(ctx());
  assert.equal((await app.request("http://evil.test/api/state", { headers: { host: "evil.test" } })).status, 403);
  assert.equal((await req(app, "/api/posts", { method: "POST", body: JSON.stringify(body), origin: "http://evil.test" })).status, 403);
  assert.equal((await req(app, "/api/state")).status, 200);
});

test("secrets endpoint never returns values; an upload without a file is refused", async () => {
  const app = createApp(ctx());
  process.env.COMPOSIO_API_KEY = "ak-super-private-value";
  const s = await (await req(app, "/api/secrets")).text();
  assert.doesNotMatch(s, /super-private-value/);
  assert.equal((JSON.parse(s) as Record<string, unknown>).COMPOSIO_API_KEY, true);
  delete process.env.COMPOSIO_API_KEY;
  const up = await req(app, "/api/media", { method: "POST", body: new FormData(), headers: { "content-type": "" } });
  assert.equal(up.status, 422);
});

test("config validation and help pages", async () => {
  const app = createApp(ctx());
  assert.equal((await req(app, "/api/config", { method: "PUT", body: JSON.stringify({ timezone: "Mars/Base" }) })).status, 422);
  assert.equal((await req(app, "/api/help/..%2Fsecrets")).status, 404);
});

test("wizard endpoint validates, then writes the files", async () => {
  const app = createApp(ctx());
  const bad = await req(app, "/api/wizard", { method: "POST", body: JSON.stringify({ answers: {} }) });
  assert.equal(bad.status, 422);
  assert.ok(((await bad.json()) as { errors: Record<string, string> }).errors.name);
  const answers = { name: "Café Sur", sector: "cafetería", offer: "Café de especialidad", audience: "Oficinistas", goal: "visitas", cta: "visita", tone: ["cercano"] };
  assert.equal((await req(app, "/api/wizard", { method: "POST", body: JSON.stringify({ answers: { ...answers, goal: "ventas" } }) })).status, 200);
  assert.ok(written.includes("config/voice.md") && written.includes("config/answers.json"));
});

test("ping and quit: quit only exists when the host process allows it, and it answers before it acts", async () => {
  let quits = 0, touches = 0, lastOpts: { cancelWake: boolean } | undefined;
  const withQuit = createApp({ ...ctx(), quit: (o) => { quits++; lastOpts = o; }, touch: () => { touches++; } });
  assert.equal((await req(withQuit, "/api/ping", { method: "POST" })).status, 200);
  assert.ok(touches > 0);
  const r = await req(withQuit, "/api/quit", { method: "POST" });
  assert.equal(r.status, 200);
  assert.equal(((await r.json()) as { pending: number }).pending, 0);
  assert.equal(quits, 0); // deferred until the response is out
  await new Promise((res) => setTimeout(res, 300));
  assert.equal(quits, 1);
  assert.deepEqual(lastOpts, { cancelWake: false });
  await req(withQuit, "/api/quit", { method: "POST", body: JSON.stringify({ cancelWake: true }) });
  await new Promise((res) => setTimeout(res, 300));
  assert.deepEqual(lastOpts, { cancelWake: true });
  assert.equal((await req(createApp(ctx()), "/api/quit", { method: "POST" })).status, 409);
  assert.equal((await req(withQuit, "/api/quit", { method: "POST", origin: "http://evil.test" })).status, 403);
  const st = (await (await req(createApp(ctx()), "/api/state")).json()) as { canQuit: boolean; wake: { supported: boolean } };
  assert.equal(st.canQuit, false);
  assert.equal(st.wake.supported, false);
});

test("content rules: a draft with a price saves with a warning, but cannot be scheduled", async () => {
  const app = createApp(ctx());
  const priced = { ...body, caption: "Hoy el pan a solo $1500" };
  const draft = await req(app, "/api/posts", { method: "POST", body: JSON.stringify(priced) });
  assert.equal(draft.status, 201);
  const made = (await draft.json()) as { id: string; warnings: string[] };
  assert.equal(made.warnings.length, 1);
  assert.equal((await req(app, "/api/posts", { method: "POST", body: JSON.stringify({ ...priced, scheduledAt: "2026-12-02T10:00:00Z" }) })).status, 422);
  const sched = await req(app, `/api/posts/${made.id}/schedule`, { method: "POST", body: JSON.stringify({ when: "2026-12-02T10:00:00Z" }) });
  assert.equal(sched.status, 422);
  assert.match(((await sched.json()) as { error: string }).error, /precio/);
  // fixing the text makes it schedulable
  const fixed = await req(app, `/api/posts/${made.id}`, { method: "PATCH", body: JSON.stringify({ ...body, caption: "Pan recién horneado" }) });
  assert.deepEqual(((await fixed.json()) as { warnings: string[] }).warnings, []);
  assert.equal((await req(app, `/api/posts/${made.id}/schedule`, { method: "POST", body: JSON.stringify({ when: "2026-12-02T10:00:00Z" }) })).status, 200);
});
