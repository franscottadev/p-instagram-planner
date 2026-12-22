import { app, BrowserWindow, dialog, Menu, nativeImage, shell, Tray, utilityProcess, type UtilityProcess } from "electron";
import { createWriteStream, mkdirSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import { killTree } from "./proc.ts";
import { renderHtml } from "./render-html.ts";
import type { RenderJob } from "../server/renderer.ts";

// Desktop shell. It owns no business logic: it starts the same server as `npm start` in a utility process, shows it in a
// window, keeps an icon in the menu bar / tray, and makes sure nothing is left running when the app quits.

const BACKGROUND = process.argv.includes("--background"); // started by the system to publish due posts: no window, no Dock icon
// Started by the person's agent through the MCP bridge: no window, stays until it goes idle.
const HIDDEN = BACKGROUND || process.argv.includes("--mcp");
const IDLE_MINUTES = process.env.IDLE_MINUTES ?? "60";
const QUIT_GRACE_MS = 30_000; // the server waits up to 20 s for a publish pass in flight

app.setName("Instagram Planner");

let win: BrowserWindow | null = null;
let tray: Tray | null = null;
let server: UtilityProcess | null = null;
let port = 0;
let quitting = false;

const free = (start: number): Promise<number> => new Promise((resolve) => {
  const probe = createServer();
  probe.once("error", () => resolve(free(start + 1)));
  probe.listen(start, "127.0.0.1", () => probe.close(() => resolve(start)));
});

async function startServer(): Promise<void> {
  port = await free(Number(process.env.PORT ?? 4358));
  const home = process.env.PLANNER_HOME || app.getPath("userData");
  mkdirSync(home, { recursive: true });
  const log = createWriteStream(join(home, "server.log"), { flags: "a" });
  server = utilityProcess.fork(join(app.getAppPath(), "server", "index.ts"), [], {
    cwd: home,
    stdio: "pipe",
    serviceName: "Instagram Planner server",
    env: {
      ...process.env, PORT: String(port), PLANNER_HOME: home, PLANNER_APP_DIR: app.getAppPath(), IDLE_MINUTES, NO_OPEN: "1",
      PLANNER_BACKGROUND: BACKGROUND ? "1" : "",
      // How the operating system should reopen this app for the next scheduled post (see server/wake.ts).
      PLANNER_LAUNCH: JSON.stringify({ command: process.execPath, args: app.isPackaged ? ["--background"] : [app.getAppPath(), "--background"] }),
    } as Record<string, string>,
  });
  server.stdout?.pipe(log);
  server.stderr?.pipe(log);
  server.on("message", (m: { type?: string; id?: string; job?: RenderJob; route?: string }) => {
    // A new card: open the window on it, but never move a window the person may be typing in.
    if (m?.type === "show" && !BACKGROUND) {
      if (!win || win.isDestroyed()) showWindow(m.route);
      else if (!win.isVisible()) win.showInactive();
    }
    if (m?.type !== "render") return;
    renderHtml(m.job!).then(
      (r) => server?.postMessage({ type: "rendered", id: m.id, ...r }),
      (e) => server?.postMessage({ type: "rendered", id: m.id, error: e instanceof Error ? e.message : String(e) }),
    );
  });
  // The server exits when the person presses Salir, when it goes idle, or when it crashes: in every case the app is done.
  server.once("exit", (code) => {
    server = null;
    if (!quitting) {
      if (code !== 0) dialog.showErrorBox("El planificador se detuvo", `Algo falló al ejecutarse (código ${code}). El detalle quedó en ${join(home, "server.log")}.`);
      app.quit();
    }
  });
  await waitForServer();
}

async function waitForServer(): Promise<void> {
  for (let i = 0; i < 100 && server; i++) {
    try { if ((await fetch(`http://127.0.0.1:${port}/api/state`)).ok) return; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("El servidor no arrancó a tiempo.");
}

function showWindow(route = ""): void {
  if (win && !win.isDestroyed()) { win.show(); win.focus(); return; }
  win = new BrowserWindow({ width: 1180, height: 820, minWidth: 760, minHeight: 560, show: false, title: "Instagram Planner", webPreferences: { contextIsolation: true, sandbox: true } });
  win.once("ready-to-show", () => win?.show());
  // Links to other sites (help pages, service dashboards) open in the normal browser, never inside the app window.
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) void shell.openExternal(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e, url) => { if (!url.startsWith(`http://127.0.0.1:${port}`)) { e.preventDefault(); if (/^https?:/.test(url)) void shell.openExternal(url); } });
  // Closing the window does not stop the app: scheduled posts still need it. The idle timer starts counting instead.
  win.on("close", (e) => { if (!quitting) { e.preventDefault(); win?.hide(); } });
  void win.loadURL(`http://127.0.0.1:${port}/${route ? `#${route}` : ""}`);
  if (process.platform === "darwin") void app.dock?.show();
}

function makeTray(): void {
  const icon = nativeImage.createFromPath(join(electronDir(), "trayTemplate.png"));
  icon.setTemplateImage(true);
  tray = new Tray(icon);
  tray.setToolTip("Instagram Planner");
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: "Abrir el planificador", click: () => showWindow() },
    { type: "separator" },
    { label: "Salir", click: () => app.quit() },
  ]));
  tray.on("click", () => showWindow());
}
const electronDir = () => join(app.getAppPath(), "electron");

/** Edit shortcuts (copy, paste, select all) only work in the window if the app has an Edit menu. */
function makeMenu(): void {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(process.platform === "darwin" ? [{ role: "appMenu" as const }] : []),
    { role: "editMenu" as const },
    { role: "windowMenu" as const },
  ]));
}

// Quit = stop the server gracefully (it finishes a publish in flight), then make sure nothing it started survives.
app.on("before-quit", (e) => {
  if (quitting) return;
  quitting = true;
  const child = server;
  if (!child) return;
  e.preventDefault();
  const pid = child.pid;
  const done = () => { if (pid) killTree(pid); app.exit(0); };
  child.once("exit", done);
  child.kill();
  setTimeout(done, QUIT_GRACE_MS).unref();
});

if (!app.requestSingleInstanceLock()) {
  app.exit(0);
} else {
  // A second launch by the person shows the window; a second background launch (the OS task firing while we run) is ignored.
  app.on("second-instance", (_e, argv) => { if (!argv.includes("--background") && !argv.includes("--mcp")) showWindow(); });
  app.on("window-all-closed", () => { /* stay alive in the tray */ });
  app.on("activate", () => showWindow());
  void app.whenReady().then(async () => {
    if (HIDDEN && process.platform === "darwin") app.dock?.hide();
    makeMenu();
    makeTray();
    try {
      await startServer();
    } catch (e) {
      dialog.showErrorBox("No se pudo abrir el planificador", (e as Error).message);
      app.exit(1);
      return;
    }
    if (!HIDDEN) showWindow();
  });
}
