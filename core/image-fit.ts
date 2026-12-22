// How an image fits Instagram's feed ratio range. Pure (no sharp), so the editor can import it in the browser too.
export const MIN_RATIO = 0.8; // 4:5, the exact standard lower end (1080x1350)
export const MAX_RATIO = 1.91; // 1.91:1, the loose upper end
export const MAX_WIDTH = 1440;
// Wide images are padded to 1.90 (not 1.91) to stay clear of a rounding rejection on Instagram's side.
export const PAD_MAX = 1.9;
/** Share of the final image that is added border at which the difference is "big" and the user gets a stronger warning. */
export const STRONG_PAD_SHARE = 0.25;

/** Canvas size that brings a w x h image into the allowed range by ADDING border (never cropping content). */
export function paddedSize(w: number, h: number): { width: number; height: number } {
  const ratio = w / h;
  if (ratio > PAD_MAX) return { width: w, height: Math.ceil(w / PAD_MAX) };
  if (ratio < MIN_RATIO) return { width: Math.ceil(h * MIN_RATIO), height: h };
  return { width: w, height: h };
}

export const ratioLabel = (w: number, h: number): string => `${(w / h).toFixed(2).replace(".", ",")}:1`;

export type Fit = { level: "ok" | "padded" | "strong"; message: string | null };

/** A story fills a 9:16 screen. Nothing is added or cropped here; the person is only warned. */
export function describeStoryFit(w: number, h: number): Fit {
  if (Math.abs(w / h - 9 / 16) <= 0.02) return { level: "ok", message: null };
  return { level: "padded", message: `La imagen tiene proporción ${ratioLabel(w, h)}. Las historias se ven en 9:16 (1080×1920): con otra proporción pueden quedar recortes o espacios vacíos.` };
}

/** What to tell the user about an ORIGINAL image of w x h. */
export function describeFit(w: number, h: number): Fit {
  const t = paddedSize(w, h);
  if (t.width === w && t.height === h) return { level: "ok", message: null };
  const where = w / h > PAD_MAX ? "arriba y abajo" : "a los costados";
  const share = 1 - (w * h) / (t.width * t.height);
  const base = `La imagen original tiene proporción ${ratioLabel(w, h)} y Instagram acepta de 0,80 a 1,90. Se agregaron bordes ${where} para que entre sin recortar.`;
  return share >= STRONG_PAD_SHARE
    ? { level: "strong", message: `${base} Es muy distinta: ${Math.round(share * 100)}% de la imagen final son bordes. Conviene subir una más cercana a 4:5 (1080×1350) o cuadrada.` }
    : { level: "padded", message: base };
}

/** Instagram crops every slide of a carousel to the first slide's ratio. Warns when the slides differ noticeably. */
export function carouselMismatch(media: { w?: number; h?: number }[]): string | null {
  const ratios = media.filter((m) => m.w && m.h).map((m) => (m.w as number) / (m.h as number));
  if (ratios.length < 2) return null;
  return ratios.some((r) => Math.abs(r - ratios[0]) > 0.15)
    ? "Las imágenes del carrusel tienen proporciones distintas. Instagram recorta todas al formato de la primera: conviene que sean iguales."
    : null;
}
