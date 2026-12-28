// Templates of the working folder: load, check, turn into one page and render. Shared by the agent's tools and the gallery.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import type { PlannerConfig } from "../../core/config.ts";
import { lintCopy } from "../../core/copy-lint.ts";
import { IMAGE_EXT } from "../../core/mcp/paths.ts";
import { DEFAULT_BRAND, type Brand } from "../../core/brand.ts";
import { FORMATS, TEMPLATE_ID_RE, buildDocument, checkData, checkMarkup, fixedText, styleProblems, validateManifest, type Manifest } from "../../core/template.ts";
import type { Renderer } from "../renderer.ts";
import type { Workspace } from "./workspace.ts";

export type Template = { manifest: Manifest; html: string; css: string; /** propio.css: this template's own style, over the global one. */ own?: string };

export const GLOBAL_CSS = "plantillas/global.css";

export function makeTemplates(ws: Workspace, readConfig: () => PlannerConfig) {
  const textOf = (rel: string): string => { const r = ws.read(rel); return "error" in r ? "" : r.text; };

  function ids(): string[] {
    const l = ws.list("plantillas");
    return "error" in l ? [] : l.filter((e) => e.type === "dir").map((e) => e.name);
  }

  /** `read` gives the text of one file of the template's folder; null when it is missing. */
  function parse(id: string, read: (file: string) => string | null): Template | { error: string } {
    if (!TEMPLATE_ID_RE.test(id)) return { error: `Plantilla inválida: ${id}` };
    const raw = read("plantilla.json");
    if (raw === null) return { error: `No existe la plantilla «${id}» (template_list).` };
    let json: unknown;
    try { json = JSON.parse(raw); } catch { return { error: `plantillas/${id}/plantilla.json no es un JSON válido.` }; }
    const v = validateManifest(json);
    if ("errors" in v) return { error: `La plantilla «${id}» tiene problemas:\n- ${v.errors.join("\n- ")}` };
    return { manifest: v.manifest, html: read("index.html") ?? "", css: read("style.css") ?? "", own: read("propio.css") ?? "" };
  }

  const load = (id: string) => parse(id, (file) => { const r = ws.read(`plantillas/${id}/${file}`); return "error" in r ? null : r.text; });

  /** The style shared by every template; empty when there is none. */
  const globalCss = () => textOf(GLOBAL_CSS);

  /** Why the app will not accept this template; empty when it is fine. */
  function problems(t: Template, global = globalCss()): string[] {
    const rules = readConfig().rules;
    const sample = t.manifest.sample ?? {};
    const sampled = { ...t.manifest, fields: Object.fromEntries(Object.keys(sample).map((k) => [k, t.manifest.fields[k]])) };
    const layers = [global, t.own ?? ""];
    return [...checkMarkup(t.manifest, t.html, t.css), ...styleProblems(layers[0], "global.css"), ...styleProblems(layers[1], "propio.css"), ...lintCopy(fixedText(t.html, [t.css, ...layers].join("\n")), rules), ...checkData(sampled, sample, rules).map((p) => `sample: ${p}`)];
  }

  async function asDataUrl(rel: string): Promise<string> {
    if (rel.startsWith("data:image/svg+xml;base64,")) return rel;
    const r = ws.bytes(rel);
    if ("error" in r || !(IMAGE_EXT.includes(r.ext) || r.ext === ".svg")) throw new Error(`No existe la imagen «${rel}». Traela con import_media.`);
    if (r.ext === ".svg") return `data:image/svg+xml;base64,${r.buf.toString("base64")}`;
    const img = await sharp(r.buf).rotate().resize({ width: 1600, height: 2000, fit: "inside", withoutEnlargement: true }).toBuffer({ resolveWithObject: true });
    return `data:image/${img.info.format};base64,${img.data.toString("base64")}`;
  }

  async function inlineAssets(source: string): Promise<string> {
    let css = source;
    for (const [all, , rel] of source.matchAll(/url\(\s*(["']?)asset:([^"')]+)\1\s*\)/g)) css = css.replace(all, `url("${await asDataUrl(rel.trim())}")`);
    return css;
  }

  function brand(): Brand {
    try { return { ...DEFAULT_BRAND, ...(JSON.parse(textOf("config/brand.json")) as Partial<Brand>) }; } catch { return DEFAULT_BRAND; }
  }

  /** The self-contained page for one slide, with the person's brand. */
  async function page(t: Template, data: Record<string, unknown>, n: number, total: number, global = globalCss()): Promise<string> {
    const cfg = readConfig();
    const b = brand();
    const vars: Record<string, string | string[]> = { business: cfg.business.name, handle: cfg.business.handle ? `@${cfg.business.handle}` : "", page: String(n), total: String(total) };
    if (b.logo && ws.exists(b.logo)) vars.logo = await asDataUrl(b.logo);
    for (const [k, f] of Object.entries(t.manifest.fields)) {
      const v = data[k];
      if (v === undefined || v === "") continue;
      vars[k] = f.type === "image" ? await asDataUrl(String(v)) : (v as string | string[]);
    }
    const [css, ...layers] = await Promise.all([t.css, global, t.own ?? ""].map(inlineAssets));
    return buildDocument({ format: t.manifest.format, html: t.html, css, layers, vars, brand: b });
  }

  const renderPage = (renderer: Renderer, t: Template, html: string) => renderer.render({ html, ...FORMATS[t.manifest.format], safeArea: t.manifest.format === "story" });

  return { ids, load, parse, problems, page, renderPage, globalCss, brand };
}

/** Ids of the templates shipped with the app. */
export function exampleIds(dir: string): string[] {
  return existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory() && TEMPLATE_ID_RE.test(d.name)).map((d) => d.name).sort() : [];
}

export const readExample = (dir: string, id: string) => (file: string): string | null => {
  try { return readFileSync(join(dir, id, file), "utf8"); } catch { return null; }
};
