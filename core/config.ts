// planner.config.json: what the wizard writes and the rest of the app reads. Pure parsing and validation (no fs).
import { isTimezone } from "./settings.ts";

export type PlannerConfig = {
  business: { name: string; sector: string; handle: string; website: string; country: string };
  timezone: string;
  slots: string[];
  postsPerWeek: number;
  formats: string[];
  catalog: { adapter: "none" | "file" | "google-sheet" | "shopify" | "tiendanube" | "supabase"; options: Record<string, string> };
  rules: { showPrices: boolean; showDiscounts: boolean; showStock: boolean };
};

export const DEFAULT_CONFIG: PlannerConfig = {
  business: { name: "", sector: "", handle: "", website: "", country: "" },
  timezone: "UTC",
  slots: ["09:00", "13:00", "20:00"],
  postsPerWeek: 5,
  formats: ["carousel", "image", "story"],
  catalog: { adapter: "none", options: {} },
  rules: { showPrices: false, showDiscounts: false, showStock: false },
};

const ADAPTERS = ["none", "file", "google-sheet", "shopify", "tiendanube", "supabase"];
const str = (v: unknown, d: string) => (typeof v === "string" ? v.trim() : d);

/** JSON text -> config, filling gaps with defaults; or a Spanish error. */
export function parseConfig(text: string): PlannerConfig | { error: string } {
  let raw: Record<string, any>;
  try { raw = JSON.parse(text); } catch { return { error: "planner.config.json no es un JSON válido." }; }
  if (!raw || typeof raw !== "object") return { error: "planner.config.json está vacío." };
  const d = DEFAULT_CONFIG;
  const timezone = str(raw.timezone, d.timezone);
  if (!isTimezone(timezone)) return { error: `Zona horaria inválida: ${timezone}` };
  const slots = Array.isArray(raw.slots) ? raw.slots.map(String) : d.slots;
  if (!slots.length || !slots.every((s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s))) return { error: "Los horarios deben ser HH:mm." };
  const ppw = Number(raw.postsPerWeek ?? d.postsPerWeek);
  if (!Number.isInteger(ppw) || ppw < 1 || ppw > 21) return { error: "Posts por semana: de 1 a 21." };
  const adapter = str(raw.catalog?.adapter, "none");
  if (!ADAPTERS.includes(adapter)) return { error: `Catálogo desconocido: ${adapter}` };
  const b = raw.business ?? {};
  const r = raw.rules ?? {};
  return {
    business: { name: str(b.name, ""), sector: str(b.sector, ""), handle: str(b.handle, "").replace(/^@/, ""), website: str(b.website, ""), country: str(b.country, "") },
    timezone, slots, postsPerWeek: ppw,
    formats: Array.isArray(raw.formats) ? raw.formats.map(String) : d.formats,
    catalog: { adapter: adapter as PlannerConfig["catalog"]["adapter"], options: Object.fromEntries(Object.entries(raw.catalog?.options ?? {}).map(([k, v]) => [k, String(v)])) },
    rules: { showPrices: r.showPrices === true, showDiscounts: r.showDiscounts === true, showStock: r.showStock === true },
  };
}
