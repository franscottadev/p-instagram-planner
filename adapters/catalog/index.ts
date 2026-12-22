import { readFileSync } from "node:fs";
import { applyRules, itemsFromCsv, itemsFromJson, type CatalogItem } from "../../core/catalog.ts";
import type { PlannerConfig } from "../../core/config.ts";

// Loads the catalog chosen in the wizard. "none" is a valid answer: the planner then works from topics only.
export type CatalogResult = { items: CatalogItem[]; skipped: number; source: string };

/** Google's "publish to web" links already return CSV; a normal edit link is turned into its CSV export. */
export function sheetCsvUrl(link: string): string {
  const m = link.match(/^https:\/\/docs\.google\.com\/spreadsheets\/d\/([A-Za-z0-9_-]+)\/edit(?:[^#]*gid=(\d+))?/);
  return m ? `https://docs.google.com/spreadsheets/d/${m[1]}/export?format=csv${m[2] ? `&gid=${m[2]}` : ""}` : link;
}

export async function loadCatalog(config: PlannerConfig, fetchFn: typeof fetch = fetch): Promise<CatalogResult> {
  const { adapter, options } = config.catalog;
  const finish = (r: { items: CatalogItem[]; skipped: number }, source: string): CatalogResult => ({ ...r, items: applyRules(r.items, config.rules), source });
  if (adapter === "none") return { items: [], skipped: 0, source: "ninguno" };
  const source = options.source;
  if (!source) throw new Error("El catálogo no tiene ruta o link cargado. Revisá el asistente.");
  if (adapter === "file") {
    let text: string;
    try { text = readFileSync(source, "utf8"); } catch { throw new Error(`No pude leer el archivo ${source}.`); }
    return finish(source.toLowerCase().endsWith(".json") ? itemsFromJson(text) : itemsFromCsv(text), source);
  }
  if (adapter === "google-sheet") {
    if (!/^https:\/\//.test(source)) throw new Error("El link de la planilla debe empezar con https://");
    const res = await fetchFn(sheetCsvUrl(source));
    if (!res.ok) throw new Error(`No pude leer la planilla (${res.status}). ¿Está publicada en la web como CSV? Ver la guía catalogo-google-sheet.`);
    const text = await res.text();
    if (/^\s*<!doctype html|^\s*<html/i.test(text)) throw new Error("Google devolvió una página en vez de datos: la planilla no está publicada como CSV.");
    return finish(itemsFromCsv(text), source);
  }
  throw new Error(`El catálogo «${adapter}» todavía no está disponible.`);
}
