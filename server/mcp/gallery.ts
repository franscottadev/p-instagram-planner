// The "Plantillas" screen: every template with a real render of it, cached until the template or the brand changes.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Hono } from "hono";
import type { PlannerConfig } from "../../core/config.ts";
import { FORMATS, TEMPLATE_ID_RE, previewData } from "../../core/template.ts";
import type { Renderer } from "../renderer.ts";
import { makeTemplates, type Template } from "./templates.ts";
import type { Workspace } from "./workspace.ts";

/** Stands in for a photo the template requires. */
const PHOTO = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1350" preserveAspectRatio="xMidYMid slice"><rect width="1080" height="1350" fill="#9ca3af"/><circle cx="780" cy="420" r="110" fill="#d1d5db"/><path d="M0 1350 380 700l240 380 130-190 330 460z" fill="#6b7280"/></svg>').toString("base64")}`;

export function mountGallery(app: Hono, d: { ws: Workspace; readConfig: () => PlannerConfig; renderer: Renderer | null; previewDir: string }): void {
  const templates = makeTemplates(d.ws, d.readConfig);
  let queue: Promise<unknown> = Promise.resolve(); // one hidden window at a time

  async function prepare(t: Template) {
    const data: Record<string, unknown> = previewData(t.manifest);
    for (const [k, f] of Object.entries(t.manifest.fields)) if (f.type === "image" && f.required) data[k] = PHOTO;
    const html = await templates.page(t, data, 1, 1);
    return { html, hash: createHash("sha256").update(html).digest("hex").slice(0, 16) };
  }

  app.get("/api/templates", async (c) => {
    const out = [];
    for (const id of templates.ids()) {
      const t = templates.load(id);
      if ("error" in t) { out.push({ id, name: id, problem: t.error }); continue; }
      const { name, description, format, fields } = t.manifest;
      const base = { id, name, description, format, fields, ...FORMATS[format] };
      const problems = templates.problems(t);
      if (problems.length) { out.push({ ...base, problem: problems.join(" ") }); continue; }
      try { out.push({ ...base, version: (await prepare(t)).hash }); }
      catch (e) { out.push({ ...base, problem: (e as Error).message }); }
    }
    return c.json({ templates: out, canRender: !!d.renderer });
  });

  app.get("/api/templates/:id/preview.jpg", async (c) => {
    const id = c.req.param("id");
    const t = TEMPLATE_ID_RE.test(id) ? templates.load(id) : null;
    if (!t || "error" in t || templates.problems(t).length) return c.json({ error: "Esa plantilla no se puede dibujar." }, 404);
    if (!d.renderer) return c.json({ error: "Las muestras se dibujan en la app de escritorio." }, 503);
    try {
      const { html, hash } = await prepare(t);
      const file = join(d.previewDir, `${id}.${hash}.jpg`);
      const job = queue.then(async () => {
        if (existsSync(file)) return;
        const { jpeg } = await templates.renderPage(d.renderer!, t, html);
        mkdirSync(d.previewDir, { recursive: true });
        for (const f of readdirSync(d.previewDir)) if (f.startsWith(`${id}.`)) rmSync(join(d.previewDir, f), { force: true });
        writeFileSync(file, jpeg);
      });
      queue = job.catch(() => {});
      await job;
      return new Response(new Uint8Array(readFileSync(file)), { headers: { "content-type": "image/jpeg", "cache-control": "no-store" } });
    } catch (e) {
      return c.json({ error: (e as Error).message }, 500);
    }
  });
}
