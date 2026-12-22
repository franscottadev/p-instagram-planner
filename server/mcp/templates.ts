// Templates of the working folder: load, check, turn into one page and render. Shared by the agent's tools and the gallery.
import sharp from "sharp";
import type { PlannerConfig } from "../../core/config.ts";
import { lintCopy } from "../../core/copy-lint.ts";
import { IMAGE_EXT } from "../../core/mcp/paths.ts";
import { DEFAULT_BRAND, type Brand } from "../../core/brand.ts";
import { FORMATS, TEMPLATE_ID_RE, buildDocument, checkData, checkMarkup, fixedText, validateManifest, type Manifest } from "../../core/template.ts";
import type { Renderer } from "../renderer.ts";
import type { Workspace } from "./workspace.ts";

export type Template = { manifest: Manifest; html: string; css: string };

export function makeTemplates(ws: Workspace, readConfig: () => PlannerConfig) {
  const textOf = (rel: string): string => { const r = ws.read(rel); return "error" in r ? "" : r.text; };

  function ids(): string[] {
    const l = ws.list("plantillas");
    return "error" in l ? [] : l.filter((e) => e.type === "dir").map((e) => e.name);
  }

  function load(id: string): Template | { error: string } {
    if (!TEMPLATE_ID_RE.test(id)) return { error: `Plantilla inválida: ${id}` };
    const raw = ws.read(`plantillas/${id}/plantilla.json`);
    if ("error" in raw) return { error: `No existe la plantilla «${id}» (template_list).` };
    let json: unknown;
    try { json = JSON.parse(raw.text); } catch { return { error: `plantillas/${id}/plantilla.json no es un JSON válido.` }; }
    const v = validateManifest(json);
    if ("errors" in v) return { error: `La plantilla «${id}» tiene problemas:\n- ${v.errors.join("\n- ")}` };
    return { manifest: v.manifest, html: textOf(`plantillas/${id}/index.html`), css: textOf(`plantillas/${id}/style.css`) };
  }

  /** Why the app will not accept this template; empty when it is fine. */
  function problems(t: Template): string[] {
    const rules = readConfig().rules;
    const sample = t.manifest.sample ?? {};
    const sampled = { ...t.manifest, fields: Object.fromEntries(Object.keys(sample).map((k) => [k, t.manifest.fields[k]])) };
    return [...checkMarkup(t.manifest, t.html, t.css), ...lintCopy(fixedText(t.html, t.css), rules), ...checkData(sampled, sample, rules).map((p) => `sample: ${p}`)];
  }

  async function asDataUrl(rel: string): Promise<string> {
    if (rel.startsWith("data:image/svg+xml;base64,")) return rel;
    const r = ws.bytes(rel);
    if ("error" in r || !(IMAGE_EXT.includes(r.ext) || r.ext === ".svg")) throw new Error(`No existe la imagen «${rel}». Traela con import_media.`);
    if (r.ext === ".svg") return `data:image/svg+xml;base64,${r.buf.toString("base64")}`;
    const img = await sharp(r.buf).rotate().resize({ width: 1600, height: 2000, fit: "inside", withoutEnlargement: true }).toBuffer({ resolveWithObject: true });
    return `data:image/${img.info.format};base64,${img.data.toString("base64")}`;
  }

  function brand(): Brand {
    try { return { ...DEFAULT_BRAND, ...(JSON.parse(textOf("config/brand.json")) as Partial<Brand>) }; } catch { return DEFAULT_BRAND; }
  }

  /** The self-contained page for one slide, with the person's brand. */
  async function page(t: Template, data: Record<string, unknown>, n: number, total: number): Promise<string> {
    const cfg = readConfig();
    const b = brand();
    const vars: Record<string, string | string[]> = { business: cfg.business.name, handle: cfg.business.handle ? `@${cfg.business.handle}` : "", page: String(n), total: String(total) };
    if (b.logo && ws.exists(b.logo)) vars.logo = await asDataUrl(b.logo);
    for (const [k, f] of Object.entries(t.manifest.fields)) {
      const v = data[k];
      if (v === undefined || v === "") continue;
      vars[k] = f.type === "image" ? await asDataUrl(String(v)) : (v as string | string[]);
    }
    let css = t.css;
    for (const [all, , rel] of t.css.matchAll(/url\(\s*(["']?)asset:([^"')]+)\1\s*\)/g)) css = css.replace(all, `url("${await asDataUrl(rel.trim())}")`);
    return buildDocument({ format: t.manifest.format, html: t.html, css, vars, brand: b });
  }

  const renderPage = (renderer: Renderer, t: Template, html: string) => renderer.render({ html, ...FORMATS[t.manifest.format], safeArea: t.manifest.format === "story" });

  return { ids, load, problems, page, renderPage };
}
