// Which files the agent may touch. Paths are relative to the person's data folder; anything else is refused. Pure.
// The real-path check (symlinks) happens in server/agent/workspace.ts; this is the part that does not need a disk.

/** Top-level folders of the working area. Everything else in the data folder (database, .env, cache, renders of the scripts) is out of reach. */
export const AREAS = ["config", "series", "plantillas", "skills", "notas", "assets", "out"] as const;
export const WRITE_EXT = [".md", ".json", ".txt", ".csv"];
/** Code is only writable inside plantillas/. */
export const TEMPLATE_EXT = [".html", ".css"];
export const VIDEO_EXT = [".mp4", ".mov"];
export const READ_EXT = [...WRITE_EXT, ...TEMPLATE_EXT, ...VIDEO_EXT, ".png", ".jpg", ".jpeg", ".webp", ".svg"];
export const IMAGE_EXT = [".png", ".jpg", ".jpeg", ".webp"];
/** Files the app itself depends on: readable, but only the person edits them (the content rules live in planner.config.json). */
export const PROTECTED = ["config/planner.config.json", "config/answers.json", "config/brand.json"];
export const MAX_DEPTH = 6;
export const MAX_READ_BYTES = 200_000;
export const MAX_WRITE_BYTES = 200_000;

const SEGMENT = /^[\p{L}\p{N}][\p{L}\p{N} ._-]{0,80}$/u;

export const extOf = (p: string): string => { const i = p.lastIndexOf("."); return i < 0 ? "" : p.slice(i).toLowerCase(); };

/** Normalized relative path ("config/voice.md"), or a Spanish reason it is not allowed. */
export function cleanPath(input: unknown): { path: string } | { error: string } {
  if (typeof input !== "string" || !input.trim()) return { error: "Falta la ruta." };
  const raw = input.trim().replace(/\\/g, "/");
  if (raw.includes("\0")) return { error: "Ruta inválida." };
  if (raw.startsWith("/") || /^[A-Za-z]:/.test(raw) || raw.startsWith("~")) return { error: "Usá rutas relativas a tu carpeta de trabajo, por ejemplo config/voice.md." };
  const parts = raw.split("/").filter((s) => s !== "" && s !== ".");
  if (!parts.length) return { error: "Falta la ruta." };
  if (parts.some((s) => s === "..")) return { error: "No se puede salir de la carpeta de trabajo." };
  if (parts.length > MAX_DEPTH) return { error: `La ruta tiene demasiados niveles (máximo ${MAX_DEPTH}).` };
  if (!(AREAS as readonly string[]).includes(parts[0])) return { error: `Solo podés trabajar en: ${AREAS.join(", ")}.` };
  for (const s of parts) if (!SEGMENT.test(s)) return { error: `Nombre no permitido: «${s}». Usá letras, números, espacios, punto, guion y guion bajo.` };
  return { path: parts.join("/") };
}

export const isProtected = (path: string): boolean => PROTECTED.includes(path);

export function readProblem(path: string): string | null {
  return READ_EXT.includes(extOf(path)) ? null : `Solo se pueden leer archivos ${READ_EXT.join(", ")}.`;
}

export function writeProblem(path: string): string | null {
  if (isProtected(path)) return `«${path}» lo usa la app y solo lo cambia la persona desde Configuración o el asistente inicial.`;
  if (path.startsWith("plantillas/") && TEMPLATE_EXT.includes(extOf(path))) return null;
  if (!WRITE_EXT.includes(extOf(path))) return `Solo se pueden escribir archivos ${WRITE_EXT.join(", ")}.`;
  return null;
}

/** Folder (inside `out/`) a render may write to. */
export const isRenderId = (id: string): boolean => /^[a-z0-9][a-z0-9-]{0,59}$/.test(id);
