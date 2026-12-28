import type { Hono } from "hono";
import type { Ctx } from "../app.ts";
import { makeTools, type ToolDeps } from "./tools.ts";
import type { Workspace } from "./workspace.ts";
import type { Renderer } from "../renderer.ts";
import * as store from "./store.ts";
import { makeTemplates } from "./templates.ts";
import { styleSummary } from "../../core/template.ts";
import { parseBrand } from "../../core/brand-form.ts";
import type { Check, UpdateResult } from "../update.ts";
import { mountGallery } from "./gallery.ts";
import { TOOLS } from "../../core/mcp/tool-specs.ts";
import { validateInput } from "../../core/mcp/validate.ts";
import { copyReport } from "../../core/mcp/copy-check.ts";
import { VIDEO_EXT, extOf } from "../../core/mcp/paths.ts";
import { parseNewPost, parseWhen, scheduleBlocker, type MediaItem } from "../../core/post-core.ts";
import { probeVideo } from "../../core/video.ts";
import { createPost, getPost, schedulePost, setMedia, unschedulePost } from "../posts.ts";
import { hostMedia } from "../hosting.ts";
import { saveMedia } from "../media-store.ts";
import { prepareImage } from "../image-format.ts";
import { publishEnabled, servicesStatus } from "../services.ts";

/** What the server provides to the agent's tools besides the database (see server/index.ts). */
export type McpCtx = {
  ws: Workspace;
  loadCatalog: ToolDeps["loadCatalog"];
  renderer: Renderer | null;
  /** The templates shipped with the app, offered in the gallery. */
  examplesDir: string;
  /** Where the template previews are cached. */
  previewDir: string;
  /** How an agent on this computer starts the MCP server. */
  setup?: { command: string; args: string[]; env: Record<string, string> };
  /** Brings the app window to the pending cards. */
  showPending?(): void;
  /** Desktop app only: updating closes the app and opens it again. */
  update?: { check(): Promise<Check>; start(): void; last(): UpdateResult | null };
};

const MIME: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".mp4": "video/mp4", ".mov": "video/quicktime", ".json": "application/json", ".md": "text/plain; charset=utf-8", ".txt": "text/plain; charset=utf-8", ".csv": "text/csv; charset=utf-8", ".html": "text/plain; charset=utf-8", ".css": "text/plain; charset=utf-8" };

export function mountMcp(app: Hono, ctx: Ctx): void {
  const m = ctx.mcp!;
  const now = () => ctx.now?.() ?? new Date();
  const deps = (): ToolDeps => ({
    db: ctx.db, ws: m.ws, now, isConfigured: ctx.isConfigured, readConfig: ctx.readConfig, writeFiles: ctx.writeFiles, loadCatalog: m.loadCatalog, renderer: m.renderer, update: m.update, examplesDir: m.examplesDir,
    connections: () => { const s = servicesStatus(); return { instagram: !!s.find((x) => x.id === "instagram")?.configured, media: !!s.find((x) => x.id === "media")?.configured, publishing: publishEnabled() }; },
  });

  // ---- the agent's door: the MCP bridge (mcp/server.ts) forwards every tool call here ----
  app.post("/api/mcp/tool", async (c) => {
    const b = (await c.req.json().catch(() => null)) as { session?: unknown; name?: unknown; input?: unknown } | null;
    const session = typeof b?.session === "string" && /^[A-Za-z0-9-]{8,60}$/.test(b.session) ? b.session : "";
    const spec = TOOLS.find((t) => t.name === b?.name);
    if (!session || !spec) return c.json({ content: "Herramienta o sesión desconocida.", isError: true }, 404);
    const input = (b!.input && typeof b!.input === "object" ? b!.input : {}) as Record<string, unknown>;
    const problems = validateInput(input, spec.schema);
    if (problems.length) return c.json({ content: `Argumentos inválidos:\n- ${problems.join("\n- ")}`, isError: true });
    store.ensureSession(ctx.db, session, now());
    try {
      const r = await makeTools(deps(), session).run(spec.name, input);
      if (r.proposalId) m.showPending?.();
      return c.json(r);
    } catch (e) {
      return c.json({ content: `Falló la herramienta: ${e instanceof Error ? e.message : String(e)}`, isError: true });
    }
  });

  mountGallery(app, { ws: m.ws, readConfig: ctx.readConfig, renderer: m.renderer, previewDir: m.previewDir, examplesDir: m.examplesDir });

  // ---- the brand on its own (screen «Tu marca»): the person's, the agent has no tool for it ----
  const brandNow = makeTemplates(m.ws, ctx.readConfig);
  app.get("/api/brand", (c) => c.json({ brand: brandNow.brand(), overridden: styleSummary(brandNow.brand(), brandNow.globalCss()).fromGlobal }));
  app.put("/api/brand", async (c) => {
    const next = parseBrand(await c.req.json().catch(() => null), brandNow.brand());
    if ("error" in next) return c.json({ error: next.error }, 422);
    const json = (v: unknown) => JSON.stringify(v, null, 2) + "\n";
    const files: Record<string, string> = { "config/brand.json": json(next) };
    // The setup answers follow, so running the setup again does not bring the old colours back.
    const answers = ctx.readAnswers() as Record<string, unknown> | null;
    if (answers) files["config/answers.json"] = json({ ...answers, colorPrimary: next.colors.primary, colorAccent: next.colors.accent, colorBg: next.colors.background, colorText: next.colors.text, font: next.font, logo: next.logo ?? "" });
    ctx.writeFiles(files);
    return c.json({ ok: true });
  });

  app.get("/api/agent-setup", (c) => c.json(m.setup ?? null));

  // ---- cards: the only way the agent's proposals take effect ----
  app.get("/api/pending", (c) => c.json({ proposals: store.recentProposals(ctx.db), changes: store.recentChanges(ctx.db), update: m.update?.last() ?? null }));

  app.post("/api/proposals/:id/accept", async (c) => {
    const prop = store.getProposal(ctx.db, c.req.param("id"));
    if (!prop) return c.json({ error: "No existe la tarjeta." }, 404);
    if (prop.status !== "pending") return c.json({ error: "Esta tarjeta ya se resolvió." }, 409);
    const body = (await c.req.json().catch(() => ({}))) as { when?: unknown };
    const pl = prop.payload as Record<string, any>;
    const fail = (status: 409 | 422, error: string) => { store.setProposal(ctx.db, prop.id, "failed", { error }, now()); return c.json({ error }, status); };
    const done = (result: Record<string, unknown>) => { store.setProposal(ctx.db, prop.id, "accepted", result, now()); return c.json({ ok: true, ...result }); };
    const changed = (op: "create" | "edit" | "delete" | "move", path: string, snapshot: string | null, toPath?: string) => store.addChange(ctx.db, { threadId: prop.thread_id, op, path, snapshot, toPath }, now());
    const cfg = ctx.readConfig();

    switch (prop.kind) {
      case "create_draft": {
        // The files are copied into the local media folder; they go to the public host only when the post is scheduled.
        const media: MediaItem[] = [];
        try {
          for (const f of pl.files as string[]) {
            const bytes = m.ws.bytes(f);
            if ("error" in bytes) return fail(422, bytes.error);
            if (VIDEO_EXT.includes(extOf(f))) {
              const info = probeVideo(bytes.buf);
              media.push({ path: saveMedia(bytes.buf, bytes.ext === ".mov" ? "mov" : "mp4"), type: "video", ...(info ? { w: info.width, h: info.height } : {}) });
            } else {
              const img = await prepareImage(bytes.buf, { story: pl.kind === "story" });
              media.push({ path: saveMedia(img.buffer, "jpg"), type: "image", w: img.width, h: img.height });
            }
          }
        } catch (e) { return fail(422, `No se pudieron guardar los archivos: ${e instanceof Error ? e.message : "error"}`); }
        const post = parseNewPost({ kind: pl.kind, caption: pl.caption, hashtags: pl.hashtags, media, productSlugs: pl.productSlugs, plannedDate: pl.plannedDate, notes: pl.notes ?? "" });
        if ("error" in post) return fail(422, post.error);
        const r = createPost(ctx.db, post, "agente", undefined, now());
        if ("error" in r) return fail(422, r.error);
        return done({ postId: r.id });
      }
      case "schedule_post": {
        const post = getPost(ctx.db, pl.postId);
        if (!post) return fail(422, "El post ya no existe.");
        const w = parseWhen(typeof body.when === "string" ? body.when : pl.when, now());
        if ("error" in w) return fail(422, w.error);
        const blocker = scheduleBlocker(post);
        if (blocker) return fail(422, blocker);
        const rep = copyReport({ caption: post.caption, hashtags: post.hashtags, rules: cfg.rules });
        if (rep.problems.length) return fail(422, `El texto incumple tus reglas, corregilo antes de programar:\n- ${rep.problems.join("\n- ")}`);
        // A missing host is not the card's fault: keep it pending so the person can connect the host and press the button again.
        const hosted = await hostMedia(post.media, ctx.host());
        if ("error" in hosted) return c.json({ error: hosted.error }, 409);
        if (hosted !== post.media) setMedia(ctx.db, post.id, hosted, now());
        const r = schedulePost(ctx.db, post.id, w.when, now());
        if ("error" in r) return fail(422, r.error);
        return done({ postId: post.id, when: w.when.toISOString() });
      }
      case "unschedule_post": {
        const r = unschedulePost(ctx.db, pl.postId, now());
        return "error" in r ? fail(422, r.error) : done({ postId: pl.postId });
      }
      case "fs_delete": {
        const r = m.ws.remove(pl.path);
        if ("error" in r) return fail(422, r.error);
        changed("delete", r.rel, r.snapshot);
        return done({ path: r.rel });
      }
      case "fs_move": {
        const r = m.ws.move(pl.from, pl.to);
        if ("error" in r) return fail(422, r.error);
        changed("move", r.from, null, r.to);
        return done({ from: r.from, to: r.to });
      }
      case "fs_overwrite":
      case "style_overwrite":
      case "template_overwrite": {
        const files = prop.kind === "fs_overwrite" ? { [pl.path as string]: pl.content as string } : (pl.files as Record<string, string>);
        for (const [path, content] of Object.entries(files)) {
          const r = m.ws.write(path, content);
          if ("error" in r) return fail(422, r.error);
          changed(r.existed ? "edit" : "create", r.rel, r.snapshot);
        }
        return done({ path: Object.keys(files)[0] });
      }
      case "update_app": {
        if (!m.update) return fail(422, "Desde acá no se puede actualizar: cerrá la app y corré «npm run update».");
        const check = await m.update.check();
        if ("error" in check) return fail(422, check.error);
        const res = done({}); // saved before the app closes
        m.update.start();
        return res;
      }
      case "setup_business": {
        ctx.writeFiles(pl.files as Record<string, string>);
        return done({});
      }
    }
  });

  app.post("/api/proposals/:id/reject", (c) => {
    const prop = store.getProposal(ctx.db, c.req.param("id"));
    if (!prop) return c.json({ error: "No existe la tarjeta." }, 404);
    if (prop.status !== "pending") return c.json({ error: "Esta tarjeta ya se resolvió." }, 409);
    store.setProposal(ctx.db, prop.id, "rejected", null, now());
    return c.json({ ok: true });
  });

  app.post("/api/changes/:id/undo", (c) => {
    const ch = store.getChange(ctx.db, Number(c.req.param("id")));
    if (!ch) return c.json({ error: "No existe el cambio." }, 404);
    if (ch.undone) return c.json({ error: "Ese cambio ya se deshizo." }, 409);
    const r = m.ws.undo(ch.op, ch.path, ch.to_path, ch.snapshot);
    if ("error" in r) return c.json({ error: r.error }, 422);
    store.markUndone(ctx.db, ch.id);
    return c.json({ ok: true });
  });

  // ---- the working folder, read-only for the screen ----
  app.get("/api/files", (c) => {
    const r = m.ws.list(c.req.query("path") || undefined);
    return "error" in r ? c.json({ error: r.error }, 422) : c.json({ entries: r });
  });
  app.get("/api/file", (c) => {
    const r = m.ws.bytes(c.req.query("path"));
    if ("error" in r) return c.json({ error: r.error }, 404);
    const type = MIME[r.ext];
    if (!type) return c.json({ error: "Tipo de archivo no permitido." }, 422);
    return new Response(new Uint8Array(r.buf), { headers: { "content-type": type, "cache-control": "no-store", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'" } });
  });
}
