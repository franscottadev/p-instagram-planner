import { Hono } from "hono";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import type { Db } from "./db.ts";
import type { PlannerConfig } from "../core/config.ts";
import { parseConfig } from "../core/config.ts";
import { parseNewPost, parseWhen, scheduleBlocker } from "../core/post-core.ts";
import { lintCopy } from "../core/copy-lint.ts";
import { composeCaption } from "../core/caption.ts";
import type { MediaHost } from "../adapters/media-host/types.ts";
import { buildFiles, validate, type Answers } from "../core/wizard-spec.ts";
import { createPost, getPost, listPosts, pendingCounts, removePost, schedulePost, setMedia, unschedulePost, updatePost } from "./posts.ts";
import { prepareImage } from "./image-format.ts";
import { SERVICE_KEYS, saveEnv, isSet, type ServiceKey } from "./env.ts";
import { publishEnabled, servicesStatus, testService } from "./services.ts";
import { mountMcp, type McpCtx } from "./mcp/routes.ts";
import { pendingCards } from "./mcp/store.ts";
import { hostMedia } from "./hosting.ts";
import { readMedia, saveMedia } from "./media-store.ts";

export type Ctx = {
  db: Db;
  port: number;
  helpDir: string;
  isConfigured(): boolean;
  readConfig(): PlannerConfig;
  writeConfig(c: PlannerConfig): void;
  /** Writes wizard output (paths relative to the project) and reloads the config. */
  writeFiles(files: Record<string, string>): void;
  readAnswers(): Answers | null;
  saveLogo(bytes: Buffer, ext: string): string;
  host(): MediaHost | null;
  scheduler: { running: boolean; lastTick: string | null };
  /** Marks the app as in use (feeds the idle shutdown). */
  touch?(path: string): void;
  /** Asks the process to shut down cleanly; called after the HTTP response was sent. */
  quit?(opts: { cancelWake: boolean }): void;
  /** Automatic resume: whether this install can do it and when the system will next open the app. */
  wake?(): { supported: boolean; next: string | null };
  /** A newer version of the app, when there is one (checked in the background). Only where the app can update itself. */
  updates?: { available(): { changes: string[] } | null; check(): Promise<{ error?: string }>; start(): Promise<{ error?: string }> };
  /** The installed version and when a newer one was last looked for. */
  version?(): { hash: string; date: string; checkedAt: string | null } | null;
  /** The agent's side (MCP tools, working folder, cards). Absent in setups that do not provide it. */
  mcp?: McpCtx;
  now?: () => Date;
};

const MAX_UPLOAD = 60_000_000;

export function createApp(ctx: Ctx): Hono {
  const app = new Hono();
  const now = () => ctx.now?.() ?? new Date();
  // The owner's content rules (prices, discounts, stock) apply to the final caption. A draft may break them (it is only a draft, and
  // the editor shows what to fix); anything that would be published may not.
  const rulesProblems = (caption: string, hashtags: string[]) => lintCopy(composeCaption(caption, hashtags), ctx.readConfig().rules);
  const rulesError = (problems: string[]) => `El texto incumple tus reglas, corregilo antes de programar:\n- ${problems.join("\n- ")}`;

  // Local app: refuse requests whose Host is not loopback (DNS rebinding) and writes coming from another origin (CSRF).
  app.use("*", async (c, next) => {
    const host = c.req.header("host") ?? "";
    if (![`127.0.0.1:${ctx.port}`, `localhost:${ctx.port}`].includes(host)) return c.json({ error: "Host no permitido." }, 403);
    const origin = c.req.header("origin");
    if (c.req.method !== "GET" && origin && new URL(origin).host !== host) return c.json({ error: "Origen no permitido." }, 403);
    ctx.touch?.(c.req.path);
    await next();
  });

  // The UI calls this every 30 s while a window is visible; it is the only thing keeping an idle app alive.
  app.post("/api/ping", (c) => c.json({ ok: true }));
  app.post("/api/quit", async (c) => {
    const body = (await c.req.json().catch(() => null)) as { cancelWake?: unknown } | null;
    if (!ctx.quit) return c.json({ error: "Esta versión no se puede cerrar desde la pantalla." }, 409);
    const pending = pendingCounts(ctx.db);
    setTimeout(() => ctx.quit?.({ cancelWake: body?.cancelWake === true }), 200); // let the response go out first
    return c.json({ ok: true, pending: pending.scheduled + pending.publishing });
  });

  // The click on the banner is the person's confirmation.
  app.post("/api/update", async (c) => {
    if (!ctx.updates) return c.json({ error: "Desde acá no se puede actualizar: cerrá la app y corré «npm run update»." }, 409);
    const r = await ctx.updates.start();
    return r.error ? c.json({ error: r.error }, 409) : c.json({ ok: true });
  });

  app.post("/api/update/check", async (c) => {
    if (!ctx.updates) return c.json({ error: "Desde acá no se puede buscar actualizaciones." }, 409);
    const r = await ctx.updates.check();
    return r.error ? c.json({ error: r.error }, 409) : c.json({ upToDate: !ctx.updates.available() });
  });

  app.get("/api/state", (c) => {
    const version = ctx.version?.() ?? null;
    const cfg = ctx.readConfig();
    return c.json({ configured: ctx.isConfigured(), business: cfg.business, timezone: cfg.timezone, slots: cfg.slots, publishEnabled: publishEnabled(), scheduler: ctx.scheduler, services: servicesStatus(), pending: pendingCounts(ctx.db).scheduled + pendingCounts(ctx.db).publishing, canQuit: !!ctx.quit, cards: pendingCards(ctx.db), wake: ctx.wake?.() ?? { supported: false, next: null }, update: ctx.updates?.available() ?? null, app: version && { ...version, canCheck: !!ctx.updates } });
  });

  app.get("/api/config", (c) => c.json(ctx.readConfig()));
  app.put("/api/config", async (c) => {
    const parsed = parseConfig(JSON.stringify(await c.req.json().catch(() => null)));
    if ("error" in parsed) return c.json({ error: parsed.error }, 422);
    ctx.writeConfig(parsed);
    return c.json({ ok: true });
  });

  // Wizard: validate, then write config/*. The same answers always produce the same files (core/wizard-spec.ts).
  app.get("/api/wizard", (c) => c.json({ answers: ctx.readAnswers() }));
  app.post("/api/wizard", async (c) => {
    const body = (await c.req.json().catch(() => null)) as { answers?: Answers } | null;
    if (!body?.answers || typeof body.answers !== "object") return c.json({ error: "Faltan las respuestas." }, 422);
    const errors = validate(body.answers);
    if (Object.keys(errors).length) return c.json({ error: "Revisá las respuestas marcadas.", errors }, 422);
    const files = buildFiles(body.answers);
    files["config/answers.json"] = JSON.stringify(body.answers, null, 2) + "\n";
    ctx.writeFiles(files);
    return c.json({ ok: true, files: Object.keys(files) });
  });
  app.post("/api/brand/logo", async (c) => {
    const file = (await c.req.parseBody()).file;
    const ext = file instanceof File ? ({ "image/png": "png", "image/jpeg": "jpg", "image/svg+xml": "svg", "image/webp": "webp" } as Record<string, string>)[file.type] : undefined;
    if (!(file instanceof File) || !ext) return c.json({ error: "Subí un logo PNG, JPG, SVG o WebP." }, 422);
    if (file.size > 5_000_000) return c.json({ error: "El logo pesa más de 5 MB." }, 422);
    return c.json({ path: ctx.saveLogo(Buffer.from(await file.arrayBuffer()), ext) });
  });

  // Secrets: write-only. The answer says which keys are set, never their values.
  app.get("/api/secrets", (c) => c.json(Object.fromEntries(SERVICE_KEYS.map((k) => [k, k === "PUBLISH_ENABLED" ? publishEnabled() : isSet(k)]))));
  app.put("/api/secrets", async (c) => {
    const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object") return c.json({ error: "Cuerpo inválido." }, 422);
    const updates: Record<string, string> = {};
    for (const [k, v] of Object.entries(body)) {
      if (typeof v !== "string") return c.json({ error: `${k} debe ser texto.` }, 422);
      if (v.trim() !== "" || k === "PUBLISH_ENABLED") updates[k] = v.trim(); // an empty field means "keep what is saved"
    }
    try { saveEnv(updates); } catch (e) { return c.json({ error: (e as Error).message }, 422); }
    return c.json({ ok: true });
  });
  app.post("/api/test/:service", async (c) => {
    const problem = await testService(c.req.param("service"));
    return c.json(problem ? { ok: false, error: problem } : { ok: true });
  });

  app.get("/api/posts", (c) => c.json({ posts: listPosts(ctx.db, { from: c.req.query("from"), to: c.req.query("to"), status: c.req.query("status") }) }));
  app.post("/api/posts", async (c) => {
    const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
    const post = parseNewPost(body);
    if ("error" in post) return c.json({ error: post.error }, 422);
    let when: Date | undefined;
    if (body?.scheduledAt) {
      const w = parseWhen(body.scheduledAt, now());
      if ("error" in w) return c.json({ error: w.error }, 422);
      when = w.when;
    }
    const warnings = rulesProblems(post.caption, post.hashtags);
    if (when && warnings.length) return c.json({ error: rulesError(warnings) }, 422);
    if (when) {
      const blocker = scheduleBlocker(post);
      if (blocker) return c.json({ error: blocker }, 422);
      const hosted = await hostMedia(post.media, ctx.host());
      if ("error" in hosted) return c.json({ error: hosted.error }, 409);
      post.media = hosted;
    }
    const r = createPost(ctx.db, post, typeof body?.source === "string" ? body.source.slice(0, 20) : "ui", when, now());
    return "error" in r ? c.json({ error: r.error }, 422) : c.json({ id: r.id, status: when ? "scheduled" : "draft", warnings }, 201);
  });
  app.get("/api/posts/:id", (c) => { const p = getPost(ctx.db, c.req.param("id")); return p ? c.json({ post: p }) : c.json({ error: "No existe." }, 404); });
  app.patch("/api/posts/:id", async (c) => {
    const post = parseNewPost(await c.req.json().catch(() => null));
    if ("error" in post) return c.json({ error: post.error }, 422);
    const warnings = rulesProblems(post.caption, post.hashtags);
    if (warnings.length && getPost(ctx.db, c.req.param("id"))?.status === "scheduled") return c.json({ error: rulesError(warnings) }, 422);
    const r = updatePost(ctx.db, c.req.param("id"), post, now());
    return "error" in r ? c.json({ error: r.error }, 422) : c.json({ ok: true, warnings });
  });
  app.post("/api/posts/:id/schedule", async (c) => {
    const body = (await c.req.json().catch(() => null)) as { when?: unknown } | null;
    const w = parseWhen(body?.when, now());
    if ("error" in w) return c.json({ error: w.error }, 422);
    const cur = getPost(ctx.db, c.req.param("id"));
    const problems = cur ? rulesProblems(cur.caption, cur.hashtags) : [];
    if (problems.length) return c.json({ error: rulesError(problems) }, 422);
    if (cur) {
      const blocker = scheduleBlocker(cur);
      if (blocker) return c.json({ error: blocker }, 422);
      // The files go to the public host now, not when they were added: drafts never need an account.
      const hosted = await hostMedia(cur.media, ctx.host());
      if ("error" in hosted) return c.json({ error: hosted.error }, 409);
      if (hosted !== cur.media) setMedia(ctx.db, cur.id, hosted, now());
    }
    const r = schedulePost(ctx.db, c.req.param("id"), w.when, now());
    return "error" in r ? c.json({ error: r.error }, 422) : c.json({ ok: true });
  });
  app.post("/api/posts/:id/unschedule", (c) => { const r = unschedulePost(ctx.db, c.req.param("id"), now()); return "error" in r ? c.json({ error: r.error }, 422) : c.json({ ok: true }); });
  app.delete("/api/posts/:id", (c) => { const r = removePost(ctx.db, c.req.param("id"), now()); return "error" in r ? c.json({ error: r.error }, 422) : c.json(r); });

  // Upload: images are fitted to Instagram's rules and saved in the local media/ folder. They reach the public host only when the post is scheduled.
  app.post("/api/media", async (c) => {
    const form = await c.req.parseBody();
    const file = form.file;
    if (!(file instanceof File)) return c.json({ error: "Falta el archivo." }, 422);
    const story = form.story === "true";
    const isVideo = file.type === "video/mp4" || file.type === "video/quicktime";
    if (!isVideo && !file.type.startsWith("image/")) return c.json({ error: "Subí una imagen o un video mp4/mov." }, 422);
    if (file.size > MAX_UPLOAD) return c.json({ error: "El archivo es demasiado pesado (máximo 60 MB)." }, 422);
    const raw = Buffer.from(await file.arrayBuffer());
    try {
      if (isVideo) return c.json({ path: saveMedia(raw, file.type === "video/mp4" ? "mp4" : "mov"), type: "video" });
      const img = await prepareImage(raw, { story }).catch(() => null);
      if (!img) return c.json({ error: "No se pudo leer la imagen." }, 422);
      return c.json({ path: saveMedia(img.buffer, "jpg"), type: "image", w: img.width, h: img.height, fit: img.fit });
    } catch (e) {
      return c.json({ error: e instanceof Error ? e.message : "No se pudo guardar el archivo." }, 500);
    }
  });
  app.get("/api/media/file/:name", (c) => {
    const f = readMedia(`media/${c.req.param("name")}`);
    if (!f) return c.json({ error: "No existe." }, 404);
    return new Response(new Uint8Array(f.bytes), { headers: { "content-type": f.mime, "cache-control": "private, max-age=3600", "x-content-type-options": "nosniff" } });
  });

  if (ctx.mcp) mountMcp(app, ctx);

  app.get("/api/help", (c) => c.json({ pages: existsSync(ctx.helpDir) ? readdirSync(ctx.helpDir).filter((f) => f.endsWith(".md")).map((f) => f.slice(0, -3)) : [] }));
  app.get("/api/help/:slug", (c) => {
    const slug = c.req.param("slug");
    if (!/^[a-z0-9-]+$/.test(slug)) return c.json({ error: "No existe." }, 404);
    const file = join(ctx.helpDir, `${slug}.md`);
    return existsSync(file) ? c.json({ slug, markdown: readFileSync(file, "utf8") }) : c.json({ error: "No existe." }, 404);
  });

  return app;
}
export type { ServiceKey };
