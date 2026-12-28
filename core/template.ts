// Post templates: plain HTML + CSS plus a manifest that says which fields they take. The person and their agent write them;
// this file checks them and turns template + data + brand into one self-contained document for the renderer. Pure.
import type { Brand } from "./brand.ts";
import { lintCopy } from "./copy-lint.ts";

export const FORMATS = { post: { width: 1080, height: 1350 }, square: { width: 1080, height: 1080 }, story: { width: 1080, height: 1920 } } as const;
export type Format = keyof typeof FORMATS;
export type FieldType = "text" | "list" | "image";
export type TemplateField = { type: FieldType; required?: boolean; maxLength?: number; maxItems?: number; description?: string };
export type Manifest = { name: string; description: string; format: Format; fields: Record<string, TemplateField>; sample?: Data };
export type Data = Record<string, string | string[]>;

export const TEMPLATE_ID_RE = /^[a-z0-9][a-z0-9-]{0,39}$/;
export const MAX_SLIDES = 10;
const FIELD_RE = /^[a-z][a-z0-9_]{0,30}$/;
/** Filled by the app, not by the data of each post. */
export const BUILTINS = ["business", "handle", "logo", "page", "total"] as const;

export const TEMPLATE_HELP = [
  "Una plantilla son tres archivos en plantillas/<id>/: plantilla.json, index.html y style.css.",
  "plantilla.json: { name, description, format: post (1080x1350) | square (1080x1080) | story (1080x1920), fields: { titulo: { type: text | list | image, required, maxLength, maxItems, description } }, sample: { titulo: \"texto de ejemplo para la muestra\" } }.",
  "index.html: solo el contenido del <body>. {{campo}} inserta texto; {{#campo}}…{{/campo}} se muestra si hay valor (en listas se repite y {{.}} es cada ítem); {{^campo}}…{{/campo}} si no hay.",
  "Siempre disponibles: {{business}}, {{handle}}, {{logo}}, {{page}}, {{total}}.",
  "style.css: el lienzo es el body, con el tamaño del formato. Variables de marca: --color-primary, --color-accent, --color-background, --color-text, --font.",
  "Capas de estilo (cada una pisa a la anterior): style.css de la plantilla, plantillas/global.css (estilo de TODAS, con style_save) y plantillas/<id>/propio.css (solo esa, con fs_write). Ante un cambio de fondo, tipografía o colores preguntá antes: ¿solo esta plantilla o todas?",
  "Imágenes fijas en CSS: url(\"asset:assets/textura.png\"). Fuentes: la de la marca ya está cargada; otras de Google Fonts con @import.",
  "Sin scripts, sin recursos de internet (salvo Google Fonts). En historias, dejá libres 250 px arriba y 340 px abajo.",
].join("\n");

export function validateManifest(raw: unknown): { manifest: Manifest } | { errors: string[] } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { errors: ["plantilla.json debe ser un objeto."] };
  const r = raw as Record<string, unknown>;
  const errors: string[] = [];
  const name = typeof r.name === "string" ? r.name.trim().slice(0, 60) : "";
  if (!name) errors.push("Falta name.");
  if (!(typeof r.format === "string" && r.format in FORMATS)) errors.push(`format debe ser uno de: ${Object.keys(FORMATS).join(", ")}.`);
  const fields: Record<string, TemplateField> = {};
  if (!r.fields || typeof r.fields !== "object" || Array.isArray(r.fields)) errors.push("Falta fields (un objeto; puede estar vacío).");
  else for (const [key, v] of Object.entries(r.fields as Record<string, unknown>)) {
    const f = (v ?? {}) as TemplateField;
    if (!FIELD_RE.test(key) || (BUILTINS as readonly string[]).includes(key)) errors.push(`Nombre de campo no permitido: ${key}.`);
    else if (!["text", "list", "image"].includes(f.type)) errors.push(`${key}: type debe ser text, list o image.`);
    else fields[key] = { type: f.type, required: f.required === true, ...(Number.isInteger(f.maxLength) && f.maxLength! > 0 ? { maxLength: f.maxLength } : {}), ...(Number.isInteger(f.maxItems) && f.maxItems! > 0 ? { maxItems: f.maxItems } : {}), ...(typeof f.description === "string" ? { description: f.description.slice(0, 200) } : {}) };
  }
  const sample: Data = {};
  if (r.sample !== undefined) {
    if (!r.sample || typeof r.sample !== "object" || Array.isArray(r.sample)) errors.push("sample debe ser un objeto.");
    else for (const [key, v] of Object.entries(r.sample as Record<string, unknown>)) {
      if (!fields[key] || fields[key].type === "image") errors.push(`sample.${key}: tiene que ser un campo de texto o lista.`);
      else if (typeof v === "string" || (Array.isArray(v) && v.every((x) => typeof x === "string"))) sample[key] = v as string | string[];
      else errors.push(`sample.${key}: debe ser texto o lista de textos.`);
    }
  }
  return errors.length ? { errors } : { manifest: { name, description: typeof r.description === "string" ? r.description.trim().slice(0, 300) : "", format: r.format as Format, fields, ...(Object.keys(sample).length ? { sample } : {}) } };
}

const FORBIDDEN_HTML: [RegExp, string][] = [
  [/<\s*script\b/i, "no puede llevar <script>"], [/<\s*(iframe|object|embed|frame|frameset|meta|link|base|form)\b/i, "no puede llevar iframe, object, embed, meta, link, base ni form"],
  [/[\s"'/]on[a-z]+\s*=/i, "no puede llevar manejadores on...="], [/javascript\s*:/i, "no puede llevar javascript:"],
  [/(src|href|srcset)\s*=\s*["']?\s*(https?:)?\/\//i, "no puede cargar recursos de internet (importá la imagen con import_media)"],
];
const REMOTE_CSS = /(url\(\s*["']?|@import\s+(url\(\s*)?["']?)\s*(https?:)?\/\/(?!fonts\.(googleapis|gstatic)\.com\/)/i;

/** Spanish problems with the markup; empty when the app accepts it. */
export function checkMarkup(manifest: Manifest, html: string, css: string): string[] {
  const out = FORBIDDEN_HTML.filter(([re]) => re.test(html)).map(([, why]) => `index.html ${why}.`);
  if (REMOTE_CSS.test(css) || REMOTE_CSS.test(html)) out.push("Solo se pueden cargar recursos de Google Fonts desde internet.");
  if (/<\s*\/\s*style/i.test(css)) out.push("style.css no puede cerrar etiquetas.");
  const known = new Set<string>([...Object.keys(manifest.fields), ...BUILTINS, "."]);
  for (const m of html.matchAll(/\{\{\s*[#^/]?\s*([^}\s]+)\s*\}\}/g)) if (!known.has(m[1])) out.push(`{{${m[1]}}} no está declarado en fields.`);
  return [...new Set(out)];
}

/** Errors in the data of one post for this template, including the business content rules on every visible text. */
export function checkData(manifest: Manifest, data: Record<string, unknown>, rules: { showPrices: boolean; showDiscounts: boolean; showStock: boolean }): string[] {
  const out: string[] = [];
  for (const k of Object.keys(data)) if (!(k in manifest.fields)) out.push(`«${k}» no es un campo de esta plantilla.`);
  for (const [k, f] of Object.entries(manifest.fields)) {
    const v = data[k];
    if (v === undefined || v === "" || (Array.isArray(v) && !v.length)) { if (f.required) out.push(`Falta «${k}».`); continue; }
    if (f.type === "list") {
      if (!Array.isArray(v) || !v.every((x) => typeof x === "string")) { out.push(`«${k}» debe ser una lista de textos.`); continue; }
      if (f.maxItems && v.length > f.maxItems) out.push(`«${k}»: máximo ${f.maxItems} ítems.`);
    } else if (typeof v !== "string") { out.push(`«${k}» debe ser texto.`); continue; }
    if (f.type === "image") continue;
    for (const t of Array.isArray(v) ? v : [v as string]) {
      if (f.maxLength && t.length > f.maxLength) out.push(`«${k}» pasa de ${f.maxLength} caracteres.`);
      out.push(...lintCopy(t, rules));
    }
  }
  return out;
}

/** Why a stylesheet shared by templates (global.css, propio.css) is not accepted. */
export function styleProblems(css: string, file: string): string[] {
  const out: string[] = [];
  if (REMOTE_CSS.test(css)) out.push(`${file}: solo se pueden cargar recursos de Google Fonts desde internet.`);
  if (/<\s*\/\s*style/i.test(css)) out.push(`${file} no puede cerrar etiquetas.`);
  return out;
}

export type StyleKey = "primary" | "accent" | "background" | "text" | "font";
export type StyleSummary = { colors: Record<Exclude<StyleKey, "font">, string>; font: string; fromGlobal: StyleKey[]; other: boolean };
const STYLE_VARS: Record<string, StyleKey> = { "--color-primary": "primary", "--color-accent": "accent", "--color-background": "background", "--color-text": "text", "--font": "font" };
/** Only plain colours reach the screen: nothing from a stylesheet that could load something. */
const COLOR_VALUE = /^(#[0-9a-f]{3,8}|(rgb|hsl)a?\([\d\s.,%/]+\)|[a-z]+)$/i;

/** The brand as the global style leaves it: what every template gets, in terms a person can read. */
export function styleSummary(brand: Brand, global: string): StyleSummary {
  const values: Record<StyleKey, string> = { ...brand.colors, font: brand.font };
  const changed = new Set<StyleKey>();
  let other = false;
  const rest = global.replace(/\/\*[\s\S]*?\*\//g, "").replace(/@import\s+(url\([^)]*\)|"[^"]*"|'[^']*')[^;]*;/g, "").replace(/:root\s*\{([^}]*)\}/g, (_all, body: string) => {
    for (const decl of body.split(";")) {
      if (!decl.trim()) continue;
      const at = decl.indexOf(":");
      const key = STYLE_VARS[decl.slice(0, at).trim()];
      let v = decl.slice(at + 1).replace(/!important/i, "").trim();
      const ref = STYLE_VARS[/^var\(\s*(--[\w-]+)\s*\)$/.exec(v)?.[1] ?? ""];
      if (ref) v = values[ref];
      if (key === "font") v = v.split(",")[0].replace(/["']/g, "").trim();
      if (key && v && (key === "font" || COLOR_VALUE.test(v))) { values[key] = v; changed.add(key); }
      else other = true;
    }
    return "";
  });
  const { font, ...colors } = values;
  return { colors, font, fromGlobal: [...changed], other: other || rest.trim() !== "" };
}

/** The words written into the template itself (not fields), so the content rules apply to them too. */
export function fixedText(html: string, css: string): string {
  const inHtml = html.replace(/<!--[\s\S]*?-->/g, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]*>/g, " ").replace(/\{\{[^}]*\}\}/g, " ");
  const inCss = [...css.matchAll(/content\s*:\s*(["'])((?:\\.|(?!\1).)*)\1/g)].map((m) => m[2]);
  return [inHtml, ...inCss].join(" ").replace(/\s+/g, " ").trim();
}

/** Placeholder values to preview a template that has no post yet. */
export function sampleData(manifest: Manifest): Data {
  const cut = (s: string, n?: number) => (n ? s.slice(0, n).trim() : s);
  return Object.fromEntries(Object.entries(manifest.fields).filter(([, f]) => f.type !== "image").map(([k, f]) => [k, f.type === "list"
    ? Array.from({ length: Math.min(f.maxItems ?? 3, 3) }, (_, i) => cut(`Ítem de ejemplo ${i + 1}`, f.maxLength))
    : cut(`Texto de ejemplo para ${k}`, f.maxLength)]));
}

/** What the gallery shows: the template's own example where it has one. */
export const previewData = (manifest: Manifest): Data => ({ ...sampleData(manifest), ...manifest.sample });

const escapeHtml = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** A small Mustache: {{name}} (always escaped), {{#name}}…{{/name}} and {{^name}}…{{/name}}. */
export function fill(template: string, vars: Record<string, string | string[] | undefined>): string {
  const parts = template.replace(/\{\{([#^])\s*([\w.]+)\s*\}\}([\s\S]*?)\{\{\/\s*\2\s*\}\}|\{\{\s*([\w.]+)\s*\}\}/g, (_all, mark?: string, block?: string, inner?: string, name?: string) => {
    if (name !== undefined) { const v = vars[name]; return escapeHtml(Array.isArray(v) ? v.join(", ") : (v ?? "")); }
    const v = vars[block!];
    const empty = v === undefined || v === "" || (Array.isArray(v) && !v.length);
    if (mark === "^") return empty ? fill(inner!, vars) : "";
    if (empty) return "";
    return Array.isArray(v) ? v.map((item) => fill(inner!, { ...vars, ".": item })).join("") : fill(inner!, vars);
  });
  return parts;
}

/**
 * One self-contained page. `vars` already holds data plus built-ins, with images as data URLs; `css` already has its
 * asset: references inlined. The CSP blocks scripts and every network request except Google Fonts.
 */
export function buildDocument(i: { format: Format; html: string; css: string; layers?: string[]; vars: Record<string, string | string[] | undefined>; brand: Brand }): string {
  const { width, height } = FORMATS[i.format];
  const c = i.brand.colors;
  const font = i.brand.font.replace(/[^A-Za-z0-9 ]/g, "");
  const fontUrl = `https://fonts.googleapis.com/css2?family=${font.replace(/ /g, "+")}:wght@400;700&display=swap`;
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com data:">
<link rel="stylesheet" href="${fontUrl}">
<style>
:root{--color-primary:${c.primary};--color-accent:${c.accent};--color-background:${c.background};--color-text:${c.text};--font:"${font}",system-ui,sans-serif;}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${width}px;height:${height}px;overflow:hidden}
body{background:var(--color-background);color:var(--color-text);font-family:var(--font);position:relative}
</style>
<style>
${[i.css, ...(i.layers ?? []).filter(Boolean)].join("\n</style>\n<style>\n")}
</style></head><body>
${fill(i.html, i.vars)}
</body></html>`;
}
