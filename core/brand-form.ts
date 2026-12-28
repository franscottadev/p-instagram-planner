// What the «Tu marca» screen may save. Pure.
import type { Brand } from "./brand.ts";
import { QUESTIONS } from "./wizard-spec.ts";

const HEX = /^#[0-9a-fA-F]{6}$/;
const LOGO = /^config\/brand\/logo\.(png|jpg|svg|webp)$/;

/** `current` keeps what the screen does not edit. */
export function parseBrand(input: unknown, current: Brand): Brand | { error: string } {
  const b = (input && typeof input === "object" ? input : {}) as Partial<Brand>;
  const colors = { ...current.colors };
  for (const k of ["primary", "accent", "background", "text"] as const) {
    const v = b.colors?.[k];
    if (typeof v !== "string" || !HEX.test(v)) return { error: "Color inválido (ej. #4f46e5)." };
    colors[k] = v;
  }
  if (!QUESTIONS.find((q) => q.id === "font")!.options!.some((o) => o.value === b.font)) return { error: "Elegí una tipografía de la lista." };
  if (b.logo !== null && !(typeof b.logo === "string" && LOGO.test(b.logo))) return { error: "Logo inválido: subilo desde esta pantalla." };
  return { ...current, colors, font: b.font as string, logo: b.logo };
}
