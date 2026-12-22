import type { MediaItem } from "../core/post-core.ts";
import type { MediaHost } from "../adapters/media-host/types.ts";
import { readMedia } from "./media-store.ts";

export const NO_HOST_MESSAGE = "Para programar o publicar hay que conectar el hosting de imágenes (Configuración > Hosting de imágenes). Mientras tanto, tus archivos quedan guardados en tu computadora.";

/** Uploads the files that are only local so Instagram can fetch them, and returns the media list with their public URLs. Files that already have one are left alone. */
export async function hostMedia(media: MediaItem[], host: MediaHost | null, read: typeof readMedia = readMedia): Promise<MediaItem[] | { error: string }> {
  if (!media.some((m) => !m.url)) return media;
  if (!host) return { error: NO_HOST_MESSAGE };
  const out: MediaItem[] = [];
  for (const m of media) {
    if (m.url) { out.push(m); continue; }
    const file = m.path ? read(m.path) : null;
    if (!file) return { error: "Falta un archivo del post en tu carpeta de medios. Volvé a subirlo desde el editor." };
    try {
      const up = await host.upload(file.bytes, file.mime);
      out.push({ ...m, url: up.url, ...(up.publicId ? { hostId: up.publicId } : {}) });
    } catch (e) {
      return { error: `No se pudo subir el archivo al hosting: ${e instanceof Error ? e.message : "error"}` };
    }
  }
  return out;
}

/** After a post is out, its public copies are not needed any more: delete them from the host (best effort). The local files stay. */
export async function unhostMedia(media: MediaItem[], host: MediaHost | null): Promise<MediaItem[]> {
  if (!host?.remove) return media;
  const out: MediaItem[] = [];
  for (const m of media) {
    if (m.path && m.url && m.hostId) {
      try { await host.remove({ url: m.url, publicId: m.hostId }); const { url: _u, hostId: _h, ...rest } = m; out.push(rest); continue; } catch { /* keep the URL: it can be cleaned later */ }
    }
    out.push(m);
  }
  return out;
}
