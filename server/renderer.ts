import { randomUUID } from "node:crypto";

// Turns a self-contained HTML page into a JPEG. Only Electron has a browser for that: the server runs in a utility process
// and asks the main process (electron/render-html.ts). Under plain `npm start` there is no renderer.
export type RenderJob = { html: string; width: number; height: number; safeArea: boolean };
export type Renderer = { render(job: RenderJob): Promise<{ jpeg: Buffer; warnings: string[] }> };

type Reply = { type: "rendered"; id: string; jpeg?: Uint8Array; warnings?: string[]; error?: string };
type ParentPort = { on(event: "message", fn: (e: { data: unknown }) => void): void; postMessage(message: unknown): void };
const parentPort = (): ParentPort | null => (process as unknown as { parentPort?: ParentPort }).parentPort ?? null;

/** Asks the desktop window to come forward on a screen (when there is a new card to accept). */
export const showInApp = (route: string): void => parentPort()?.postMessage({ type: "show", route });

export function electronRenderer(): Renderer | null {
  const port = parentPort();
  if (!port) return null;
  const waiting = new Map<string, (r: Reply) => void>();
  port.on("message", (e) => {
    const r = e.data as Reply;
    if (r?.type === "rendered") waiting.get(r.id)?.(r);
  });
  return {
    render: (job) => new Promise((resolve, reject) => {
      const id = randomUUID();
      const timer = setTimeout(() => { waiting.delete(id); reject(new Error("El render tardó demasiado.")); }, 60_000);
      waiting.set(id, (r) => {
        clearTimeout(timer);
        waiting.delete(id);
        if (r.error || !r.jpeg) reject(new Error(r.error ?? "El render no devolvió imagen.")); else resolve({ jpeg: Buffer.from(r.jpeg), warnings: r.warnings ?? [] });
      });
      port.postMessage({ type: "render", id, job });
    }),
  };
}
