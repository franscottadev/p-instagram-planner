// Checks and cleanup for the text of a post before it is proposed: the owner's rules (blocking), Instagram limits (blocking)
// and the "written by a machine" fingerprint (advice, and mechanical cleanup). Replaces the Python helpers of the agent skills. Pure.
import { MAX_CAPTION, MAX_HASHTAGS, composeCaption, normalizeHashtags } from "../caption.ts";
import type { PlannerConfig } from "../config.ts";
import { lintCopy } from "../copy-lint.ts";

// Invisible characters that mark pasted AI text: zero-width, word joiner, BOM, soft hyphen, bidi marks, tag characters.
// eslint-disable-next-line no-misleading-character-class
const INVISIBLE = /[\u200B-\u200F\u2060\uFEFF\u00AD\u180E\u061C]|[\u{E0000}-\u{E007F}]/gu;

/** Phrases that read as stock AI copy, in Spanish and English. Matching is advice only: the person may keep them. */
const SLOP = [
  "en el mundo de hoy", "en el vertiginoso mundo", "en la era digital", "sumérgete", "sumergite", "desbloquea", "desbloqueá", "revolucionario", "revolucionaria",
  "sin duda alguna", "no es solo", "no es solamente", "lleva tu", "llevá tu", "eleva tu", "elevá tu", "potencia tu", "potenciá tu", "te presentamos", "en conclusión", "cabe destacar",
  "es importante destacar", "un abanico de", "un sinfín de", "un mundo de posibilidades", "game-changer", "game changer", "delve", "tapestry", "unlock", "elevate your", "in today's",
];

export const cleanCopy = (text: string): string =>
  text.replace(INVISIBLE, "").replace(/\u00A0/g, " ").replace(/\s—\s/g, ", ").replace(/—/g, ", ").replace(/[ \t]+\n/g, "\n").replace(/ {2,}/g, " ").trim();

export const hasInvisible = (text: string): boolean => { INVISIBLE.lastIndex = 0; return INVISIBLE.test(text); };

export function slopHits(text: string): string[] {
  const t = text.toLowerCase();
  return SLOP.filter((s) => t.includes(s));
}

export type CopyReport = { problems: string[]; tips: string[] };

/** `caption` and `hashtags` are what will be published; `texts` are other visible texts (slide titles). */
export function copyReport(i: { caption: string; hashtags: unknown; texts?: string[]; rules: PlannerConfig["rules"]; story?: boolean }): CopyReport {
  const problems: string[] = [];
  const tips: string[] = [];
  const tags = Array.isArray(i.hashtags) ? i.hashtags : [];
  const clean = normalizeHashtags(tags);
  const all = [composeCaption(i.caption, clean), ...(i.texts ?? [])];

  for (const t of all) for (const p of lintCopy(t, i.rules)) if (!problems.includes(p)) problems.push(p);
  if (i.story && i.caption.trim()) tips.push("Las historias salen sin texto de caption: lo que quieras decir tiene que estar dentro de la imagen.");
  if (tags.length > MAX_HASHTAGS) problems.push(`Hay ${tags.length} hashtags: el máximo es ${MAX_HASHTAGS}.`);
  if (composeCaption(i.caption, clean).length > MAX_CAPTION) problems.push(`El texto supera los ${MAX_CAPTION} caracteres.`);
  if (all.some((t) => /https?:\/\/|www\./i.test(t))) problems.push("Hay un link en el texto: en Instagram no se puede tocar, sacalo.");
  if (all.some(hasInvisible)) tips.push("Hay caracteres invisibles (típicos de texto pegado desde una IA). Se pueden limpiar.");
  if (all.some((t) => t.includes("—"))) tips.push("Hay rayas largas (—): suenan a texto de máquina. Reemplazalas por comas o puntos.");
  const slop = [...new Set(all.flatMap(slopHits))];
  if (slop.length) tips.push(`Frases que suenan a texto genérico: ${slop.map((s) => `«${s}»`).join(", ")}.`);
  const first = i.caption.trim().split("\n")[0] ?? "";
  if (!i.story && first.length > 125) tips.push("La primera línea pasa de 125 caracteres: Instagram la corta con «más» y se pierde el gancho.");
  return { problems, tips };
}
