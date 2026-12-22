import { app, BrowserWindow, session } from "electron";
import { rm, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { RenderJob } from "../server/renderer.ts";

// Screenshots a template page in a hidden window with its own session: no scripts of its own (CSP), and the only network
// it may reach is Google Fonts. One render at a time.
const PARTITION = "planner-render";
const FONT_HOSTS = ["fonts.googleapis.com", "fonts.gstatic.com"];
const STORY_SAFE = { top: 250, bottom: 340 };

let queue: Promise<unknown> = Promise.resolve();
export function renderHtml(job: RenderJob): Promise<{ jpeg: Buffer; warnings: string[] }> {
  const next = queue.then(() => shoot(job));
  queue = next.catch(() => {});
  return next;
}

/** Runs inside the page: text that leaves the canvas, is clipped by its own box, or sits where Instagram covers a story. */
const inspect = (width: number, height: number, safeArea: boolean) => `(async () => {
  await document.fonts.ready;
  await Promise.all([...document.images].map((i) => i.decode().catch(() => {})));
  const out = [];
  for (const el of document.body.querySelectorAll("*")) {
    if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const name = "«" + el.textContent.trim().slice(0, 40) + "»";
    if (r.right > ${width} + 1 || r.bottom > ${height} + 1 || r.left < -1 || r.top < -1) out.push(name + " se sale de la imagen");
    else if (getComputedStyle(el).overflow !== "visible" && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 2)) out.push(name + " queda cortado por su caja");
    else if (${safeArea} && (r.top < ${STORY_SAFE.top} || r.bottom > ${height - STORY_SAFE.bottom})) out.push(name + " queda en la zona que Instagram tapa en las historias");
  }
  return out.slice(0, 10);
})()`;

async function shoot({ html, width, height, safeArea }: RenderJob): Promise<{ jpeg: Buffer; warnings: string[] }> {
  const file = join(app.getPath("temp"), `planner-render-${randomUUID()}.html`);
  const url = pathToFileURL(file).href;
  await writeFile(file, html);
  const ses = session.fromPartition(PARTITION);
  ses.webRequest.onBeforeRequest((d, done) => {
    const ok = d.url.startsWith("data:") || d.url === url || (d.url.startsWith("https://") && FONT_HOSTS.includes(new URL(d.url).hostname));
    done({ cancel: !ok });
  });
  const win = new BrowserWindow({ show: false, width: 600, height: 600, webPreferences: { partition: PARTITION, sandbox: true, contextIsolation: true } });
  try {
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("will-navigate", (e) => e.preventDefault());
    await win.loadURL(url);
    // Only after the load: the size override on a window that has not painted a page yet crashes Electron (SIGSEGV).
    const dbg = win.webContents.debugger;
    dbg.attach("1.3");
    await dbg.sendCommand("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
    const warnings = (await win.webContents.executeJavaScript(inspect(width, height, safeArea))) as string[];
    const shot = (await dbg.sendCommand("Page.captureScreenshot", { format: "jpeg", quality: 90, captureBeyondViewport: true, clip: { x: 0, y: 0, width, height, scale: 1 } })) as { data: string };
    return { jpeg: Buffer.from(shot.data, "base64"), warnings };
  } finally {
    win.destroy();
    await rm(file, { force: true });
  }
}
