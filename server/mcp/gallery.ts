// The "Plantillas" screen: every template with a real render of it, cached until the template or the brand changes.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Context, Hono } from "hono";
import type { PlannerConfig } from "../../core/config.ts";
import { FORMATS, TEMPLATE_ID_RE, previewData, styleSummary } from "../../core/template.ts";
import { parseBrand } from "../../core/brand-form.ts";
import type { Renderer } from "../renderer.ts";
import { GLOBAL_CSS, exampleIds, makeTemplates, readExample, type Template } from "./templates.ts";
import type { Workspace } from "./workspace.ts";

/** Stands in for a photo the template requires. */
const PHOTO = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1350" preserveAspectRatio="xMidYMid slice"><rect width="1080" height="1350" fill="#9ca3af"/><circle cx="780" cy="420" r="110" fill="#d1d5db"/><path d="M0 1350 380 700l240 380 130-190 330 460z" fill="#6b7280"/></svg>').toString("base64")}`;

export function mountGallery(app: Hono, d: { ws: Workspace; readConfig: () => PlannerConfig; renderer: Renderer | null; previewDir: string; examplesDir: string }): void {
  const templates = makeTemplates(d.ws, d.readConfig);
  let queue: Promise<unknown> = Promise.resolve(); // one hidden window at a time

  /** The template's example, with a stand-in for any photo it requires. */
  function exampleSlide(t: Template): Record<string, unknown> {
    const data: Record<string, unknown> = previewData(t.manifest);
    for (const [k, f] of Object.entries(t.manifest.fields)) if (f.type === "image" && f.required) data[k] = PHOTO;
    return data;
  }

  async function prepare(t: Template) {
    const data = exampleSlide(t);
    const html = await templates.page(t, data, 1, 1);
    return { html, hash: createHash("sha256").update(html).digest("hex").slice(0, 16) };
  }

  async function describe(id: string, t: Template | { error: string }) {
    if ("error" in t) return { id, name: id, problem: t.error };
    const { name, description, format, fields } = t.manifest;
    const base = { id, name, description, format, fields, ...FORMATS[format] };
    const problems = templates.problems(t);
    if (problems.length) return { ...base, problem: problems.join(" ") };
    try { return { ...base, version: (await prepare(t)).hash }; }
    catch (e) { return { ...base, problem: (e as Error).message }; }
  }
  const example = (id: string) => templates.parse(id, readExample(d.examplesDir, id));

  app.get("/api/templates", async (c) => {
    const factory = exampleIds(d.examplesDir);
    const own = templates.ids();
    const mine = [];
    for (const id of own) mine.push({ ...(await describe(id, templates.load(id))), factory: factory.includes(id), own: d.ws.exists(`plantillas/${id}/propio.css`) });
    const examples = [];
    for (const id of factory) if (!own.includes(id)) examples.push(await describe(id, example(id)));
    const css = templates.globalCss();
    return c.json({ templates: mine, examples, canRender: !!d.renderer, globalStyle: d.ws.exists(GLOBAL_CSS), style: { ...styleSummary(templates.brand(), css), css } });
  });

  /** `key` names the cache file, so an example and the person's copy do not push each other out. */
  async function preview(c: Context, key: string, t: Template | { error: string } | null) {
    if (!t || "error" in t || templates.problems(t).length) return c.json({ error: "Esa plantilla no se puede dibujar." }, 404);
    if (!d.renderer) return c.json({ error: "Las muestras se dibujan en la app de escritorio." }, 503);
    try {
      const { html, hash } = await prepare(t);
      const file = join(d.previewDir, `${key}.${hash}.jpg`);
      const job = queue.then(async () => {
        if (existsSync(file)) return;
        const { jpeg } = await templates.renderPage(d.renderer!, t, html);
        mkdirSync(d.previewDir, { recursive: true });
        for (const f of readdirSync(d.previewDir)) if (f.startsWith(`${key}.`)) rmSync(join(d.previewDir, f), { force: true });
        writeFileSync(file, jpeg);
      });
      queue = job.catch(() => {});
      await job;
      return new Response(new Uint8Array(readFileSync(file)), { headers: { "content-type": "image/jpeg", "cache-control": "no-store" } });
    } catch (e) {
      return c.json({ error: (e as Error).message }, 500);
    }
  }

  app.get("/api/templates/:id/preview.jpg", (c) => {
    const id = c.req.param("id");
    return preview(c, id, TEMPLATE_ID_RE.test(id) ? templates.load(id) : null);
  });
  app.get("/api/templates/examples/:id/preview.jpg", (c) => {
    const id = c.req.param("id");
    return preview(c, `_ej-${id}`, exampleIds(d.examplesDir).includes(id) ? example(id) : null);
  });

  // «Tu marca»: a sample carousel drawn with colours that are not saved yet.
  app.post("/api/brand/preview", async (c) => {
    const draft = parseBrand(await c.req.json().catch(() => null), templates.brand());
    if ("error" in draft) return c.json({ error: draft.error }, 422);
    if (!d.renderer) return c.json({ error: "Las muestras se dibujan en la app de escritorio." }, 503);
    const usable = (list: (Template | { error: string })[]) => list.flatMap((t) => ("error" in t || t.manifest.format !== "post" || templates.problems(t).length ? [] : [t]));
    const rank = (id: string) => { const n = ["portada", "lista", "cierre"].indexOf(id); return n < 0 ? 9 : n; };
    const byRank = (ids: string[]) => [...ids].sort((a, b) => rank(a) - rank(b));
    let shown = usable(byRank(templates.ids()).map((id) => templates.load(id)));
    if (!shown.length) shown = usable(byRank(exampleIds(d.examplesDir)).map(example));
    shown = shown.slice(0, 3);
    try {
      const slides: string[] = [];
      for (const [i, t] of shown.entries()) {
        const html = await templates.page(t, exampleSlide(t), i + 1, shown.length, templates.globalCss(), draft);
        const job = queue.then(() => templates.renderPage(d.renderer!, t, html));
        queue = job.catch(() => {});
        slides.push(`data:image/jpeg;base64,${(await job).jpeg.toString("base64")}`);
      }
      return c.json({ slides });
    } catch (e) {
      return c.json({ error: (e as Error).message }, 500);
    }
  });

  // The person's clicks: the agent has no tool for these.
  const dropStyle = (c: Context, rel: string) => (d.ws.removeStyle(rel) ? c.json({ ok: true }) : c.json({ error: "No hay un estilo para quitar." }, 404));
  app.post("/api/styles/global/remove", (c) => dropStyle(c, GLOBAL_CSS));
  app.post("/api/templates/:id/own-style/remove", (c) => {
    const id = c.req.param("id");
    return TEMPLATE_ID_RE.test(id) ? dropStyle(c, `plantillas/${id}/propio.css`) : c.json({ error: "Plantilla inválida." }, 404);
  });
  app.post("/api/templates/examples/:id/add", (c) => {
    const id = c.req.param("id");
    if (!exampleIds(d.examplesDir).includes(id)) return c.json({ error: "No existe esa plantilla de ejemplo." }, 404);
    return d.ws.addTemplate(d.examplesDir, id) ? c.json({ ok: true }) : c.json({ error: "Ya tenés una plantilla con ese nombre." }, 409);
  });
  app.post("/api/templates/:id/remove", (c) => {
    const id = c.req.param("id");
    if (!exampleIds(d.examplesDir).includes(id)) return c.json({ error: "Solo se quitan desde acá las plantillas de ejemplo." }, 404);
    return d.ws.removeTemplate(id) ? c.json({ ok: true }) : c.json({ error: "No tenés esa plantilla." }, 404);
  });
}
