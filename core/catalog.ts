// Catalog items from any source, normalized. Pure: adapters fetch the text, this file parses and applies the business rules.
export type CatalogItem = { slug: string; name: string; description: string; url: string; image: string; price: string; extra: Record<string, string> };

/** RFC 4180-style CSV: quoted fields, doubled quotes, commas and newlines inside quotes. Also accepts ; as separator. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, "");
  const first = src.split(/\r?\n/, 1)[0] ?? "";
  const sep = first.split(";").length > first.split(",").length ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"') { if (src[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && src[i + 1] === "\n") i++; row.push(cell); cell = ""; if (row.some((x) => x.trim())) rows.push(row); row = []; }
    else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}

const slugify = (s: string): string => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
const ALIASES: Record<string, string[]> = {
  slug: ["slug", "id", "sku", "codigo"], name: ["name", "nombre", "titulo", "title", "producto"], description: ["description", "descripcion", "detalle"],
  url: ["url", "link", "enlace"], image: ["image", "imagen", "foto", "image_url"], price: ["price", "precio"],
};
const norm = (h: string) => h.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();

/** Rows with a header -> items. Rows without a name are skipped; slugs are made unique. Unknown columns go to `extra`. */
export function itemsFromRecords(records: Record<string, unknown>[]): { items: CatalogItem[]; skipped: number } {
  const items: CatalogItem[] = [];
  const used = new Set<string>();
  let skipped = 0;
  for (const rec of records) {
    const byKey = new Map(Object.entries(rec).map(([k, v]) => [norm(k), String(v ?? "").trim()]));
    const pick = (field: string) => ALIASES[field].map((a) => byKey.get(a)).find((v) => v) ?? "";
    const name = pick("name");
    if (!name) { skipped++; continue; }
    let slug = slugify(pick("slug") || name) || `item-${items.length + 1}`;
    for (let n = 2; used.has(slug); n++) slug = `${slugify(pick("slug") || name)}-${n}`;
    used.add(slug);
    const known = new Set(Object.values(ALIASES).flat());
    items.push({ slug, name, description: pick("description"), url: pick("url"), image: pick("image"), price: pick("price"), extra: Object.fromEntries([...byKey].filter(([k, v]) => v && !known.has(k))) });
  }
  return { items, skipped };
}

export function itemsFromCsv(text: string) {
  const [head, ...rest] = parseCsv(text);
  if (!head) return { items: [], skipped: 0 };
  return itemsFromRecords(rest.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""]))));
}

export function itemsFromJson(text: string) {
  const data = JSON.parse(text);
  const list = Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : null;
  if (!list) throw new Error("El JSON debe ser una lista de productos.");
  return itemsFromRecords(list.filter((x: unknown): x is Record<string, unknown> => !!x && typeof x === "object"));
}

/** Business rule: prices never leave the catalog unless the owner allowed them. Links and images must be https. */
export function applyRules(items: CatalogItem[], rules: { showPrices: boolean }): CatalogItem[] {
  const https = (u: string) => (/^https:\/\//.test(u) ? u : "");
  return items.map((i) => ({ ...i, url: https(i.url), image: https(i.image), price: rules.showPrices ? i.price : "" }));
}

/** Items that were used recently are skipped so the plan does not repeat (Studio's --exclude). */
export const pickFresh = (items: CatalogItem[], recentSlugs: string[], limit: number): CatalogItem[] => items.filter((i) => !recentSlugs.includes(i.slug)).slice(0, limit);
