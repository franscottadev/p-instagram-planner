import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { execFile, spawn } from "node:child_process";
import type { Server } from "node:http";
import { Hono } from "hono";
import { createApp, type Ctx } from "./app.ts";
import { openDb } from "./db.ts";
import { CONFIG_FILE, loadConfig, saveConfig } from "./config.ts";
import { igClient, mediaHost, publishEnabled } from "./services.ts";
import { hostMedia, unhostMedia } from "./hosting.ts";
import { GRACE_MS, tick } from "./scheduler.ts";
import { nextWake } from "../core/wake.ts";
import { applyWake, launchFromEnv, wakeSupported } from "./wake.ts";
import { idleDecision, idleMsFromEnv } from "../core/idle.ts";
import { duePosts, pendingCounts, wakeCandidates } from "./posts.ts";
import { APP_DIR, DATA_DIR, DB_FILE, ENV_PATH, HOME_DIR, appPath, configPath, homePath } from "./paths.ts";
import { Workspace } from "./mcp/workspace.ts";
import { electronRenderer, showInApp } from "./renderer.ts";
import { agentSetup, electronBinary } from "./agent-setup.ts";
import { ensureShortcut } from "./shortcut.ts";
import { plannerHome } from "../mcp/client.ts";
import { checkUpdate, currentVersion, isUpdating, lastResult, lock, toolPath } from "./update.ts";
import { loadCatalog } from "../adapters/catalog/index.ts";

// Keys saved from the Configuración screen live in .env; load them here so every way of starting the server sees them.
if (existsSync(ENV_PATH)) process.loadEnvFile(ENV_PATH);

const PORT = Number(process.env.PORT ?? 4358);
const db = openDb(DB_FILE);
const IDLE_MS = idleMsFromEnv(process.env.IDLE_MINUTES); // unset = never (npm start); the desktop app sets 60
let lastActivity = Date.now();
let busy = false;

// Automatic resume (desktop app only): the OS opens the app in the background for the next scheduled post.
const LAUNCH = launchFromEnv();
const BACKGROUND = process.env.PLANNER_BACKGROUND === "1"; // opened by that task, not by the person
let uiSeen = false; // a window talked to us: from then on this is a normal session, not a background run
let wakeCancelled = false;
let wakeKey: string | null | undefined; // what is registered with the OS right now (undefined = not synced yet)
let config = loadConfig();
const scheduler = { running: false, lastTick: null as string | null };

// The agent works inside a few folders of the person's data folder; playbooks and starter templates are copied there once (and are theirs to edit).
const workspace = new Workspace(HOME_DIR, join(DATA_DIR, "historial"));
workspace.ensure();
workspace.seedSkills(appPath("agent-skills"));
workspace.refreshTemplates(appPath("starter-templates"));
const RUNTIME_FILE = homePath("runtime.json"); // how the MCP bridge finds the running app

// Only under the desktop shell (it can be closed and opened again); `npm start` users run «npm run update».
const DESKTOP = electronRenderer() !== null;
let newVersion: { changes: string[] } | null = null;
let checkedAt: string | null = null; // last check that reached the published repo
let version: { hash: string; date: string } | null = null;
void currentVersion(APP_DIR).then((v) => { version = v; });
/** Looks for a newer version. Without network or git it stays quiet. */
async function lookForUpdate() {
  const c = await checkUpdate(APP_DIR);
  if (!("error" in c)) {
    newVersion = c.changes.length ? { changes: c.changes } : null;
    checkedAt = new Date().toISOString();
  }
  return c;
}
// So an installation made from the source can be found and opened like any app. Only for the real data folder.
if (DESKTOP && existsSync(appPath("node_modules", "electron")) && HOME_DIR === plannerHome({ ...process.env, PLANNER_HOME: undefined })) {
  const bin = electronBinary(APP_DIR);
  if (bin) ensureShortcut({ bin, appDir: APP_DIR }).catch((e) => console.error("No se pudo crear el acceso a la app:", e instanceof Error ? e.message : e));
}
if (DESKTOP) { void lookForUpdate(); setInterval(() => void lookForUpdate(), 24 * 60 * 60_000).unref(); }

const ctx: Ctx = {
  db, port: PORT, helpDir: appPath("docs", "ayuda"), scheduler,
  touch: (path) => { lastActivity = Date.now(); if (path === "/api/ping" || path === "/api/mcp/tool") uiSeen = true; },
  wake: () => ({ supported: wakeSupported(LAUNCH), next: wakeKey ?? null }),
  quit: (o) => { if (o.cancelWake) wakeCancelled = true; void shutdown("pedido desde la pantalla"); },
  isConfigured: () => existsSync(CONFIG_FILE),
  readConfig: () => config,
  writeConfig: (c) => { saveConfig(c); config = loadConfig(); },
  writeFiles: (files) => {
    for (const [path, text] of Object.entries(files)) {
      if (!/^config\/[a-z0-9._-]+$/i.test(path)) throw new Error(`Ruta no permitida: ${path}`);
      mkdirSync(dirname(homePath(path)), { recursive: true });
      writeFileSync(homePath(path), text);
    }
    config = loadConfig();
  },
  readAnswers: () => (existsSync(configPath("answers.json")) ? JSON.parse(readFileSync(configPath("answers.json"), "utf8")) : null),
  saveLogo: (bytes, ext) => { mkdirSync(configPath("brand"), { recursive: true }); const p = `config/brand/logo.${ext}`; writeFileSync(homePath(p), bytes); return p; },
  host: mediaHost,
  mcp: {
    examplesDir: appPath("starter-templates"),
    previewDir: join(DATA_DIR, "previews"),
    ws: workspace,
    loadCatalog: () => loadCatalog(config),
    renderer: electronRenderer(),
    setup: agentSetup(APP_DIR, HOME_DIR),
    showPending: () => showInApp("/pendientes"),
    update: DESKTOP ? { check: lookForUpdate, start: startUpdate, last: () => lastResult(HOME_DIR) } : undefined,
  },
  version: () => (version ? { ...version, checkedAt } : null),
  updates: DESKTOP ? {
    check: async () => { const c = await lookForUpdate(); return "error" in c ? { error: c.error } : {}; },
    available: () => newVersion,
    start: async () => {
      const c = await lookForUpdate();
      if ("error" in c) return { error: c.error };
      if (!c.changes.length) return { error: "Ya estás en la última versión." };
      startUpdate();
      return {};
    },
  } : undefined,
};

/** Hands the update to a separate Node process, which waits for this app to close. */
function startUpdate() {
  if (isUpdating(HOME_DIR)) return;
  const out = openSync(homePath("update.log"), "w");
  const env: NodeJS.ProcessEnv = { ...process.env, PATH: toolPath(), PLANNER_HOME: HOME_DIR };
  const child = spawn("node", ["--experimental-strip-types", appPath("scripts", "update.ts"), `--wait=${process.pid},${process.ppid}`, "--reopen"], { cwd: APP_DIR, detached: true, windowsHide: true, stdio: ["ignore", out, out], env });
  child.on("error", (e) => console.error("No se pudo actualizar:", e.message));
  if (!child.pid) return;
  lock(HOME_DIR, child.pid);
  child.unref();
  setTimeout(() => void shutdown("actualización"), 1_000);
}

const app = new Hono();
app.route("/", createApp(ctx));
// serveStatic wants paths relative to the working directory.
const uiDir = relative(process.cwd(), appPath("ui", "dist")) || ".";
app.use("/*", serveStatic({ root: uiDir }));
app.get("*", serveStatic({ path: `${uiDir}/index.html` }));

// Scheduler: every minute, publish what is due. Starting the app also catches up (see GRACE_MS in scheduler.ts).
async function pass() {
  if (busy) return;
  busy = true;
  try {
    const r = await tick(db, igClient(), { publishEnabled: publishEnabled(), host: (m) => hostMedia(m, mediaHost()), unhost: (m) => unhostMedia(m, mediaHost()) });
    scheduler.lastTick = new Date().toISOString();
    if (r.published.length || r.failed.length || r.lost.length) console.log(`[${scheduler.lastTick}] publicados ${r.published.length}, con error ${r.failed.length}, perdidos ${r.lost.length}`);
    await syncWake();
    // Opened by the OS only to publish: once nothing is due or in flight, go back to sleep (the next wake is already registered).
    if (BACKGROUND && !uiSeen && (r.skipped || duePosts(db).length === 0)) { busy = false; void shutdown("tarea en segundo plano terminada"); }
  } catch (e) {
    console.error("Error en el programador:", e instanceof Error ? e.message : e);
  } finally {
    busy = false;
  }
}

// Always loopback: the planner has no login, so it is never reachable from the network.
const server = serve({ fetch: app.fetch, port: PORT, hostname: "127.0.0.1" }, () => {
  const url = `http://127.0.0.1:${PORT}`;
  console.log(`Instagram Planner en ${url} (dejá esta ventana abierta para que salgan los posts programados)`);
  writeFileSync(RUNTIME_FILE, JSON.stringify({ port: PORT, pid: process.pid }));
  scheduler.running = true;
  void pass();
  passTimer = setInterval(pass, 60_000);
  if (IDLE_MS > 0) idleTimer = setInterval(checkIdle, 30_000);
  if (!process.env.NO_OPEN) execFile(process.platform === "darwin" ? "open" : process.platform === "win32" ? "explorer" : "xdg-open", [url], () => {});
});

let passTimer: NodeJS.Timeout | undefined;
let idleTimer: NodeJS.Timeout | undefined;
let stopping = false;

function checkIdle() {
  const publishing = pendingCounts(db).publishing > 0; // an Instagram container in progress must be finished first
  if (idleDecision({ lastActivity, now: Date.now(), idleMs: IDLE_MS, busy: busy || publishing }) === "shutdown") void shutdown("sin uso");
}

/** Keeps the OS task pointing at the next pending post. Only when this install can resume and could actually publish. */
async function syncWake() {
  if (!LAUNCH || !wakeSupported(LAUNCH)) return;
  const canPublish = publishEnabled() && igClient() !== null;
  const when = !wakeCancelled && canPublish ? nextWake(wakeCandidates(db), new Date(), GRACE_MS) : null;
  const key = when ? when.toISOString() : null;
  if (key === wakeKey) return;
  try { await applyWake(when, LAUNCH); wakeKey = key; } catch (e) { console.error("No se pudo programar la reanudación automática:", e instanceof Error ? e.message : e); }
}

/** Clean exit: stop the timers, let a publish pass in flight finish, close the server and the database. */
async function shutdown(reason: string) {
  if (stopping) return;
  stopping = true;
  console.log(`Cerrando el planificador (${reason}).`);
  clearInterval(passTimer);
  clearInterval(idleTimer);
  scheduler.running = false;
  rmSync(RUNTIME_FILE, { force: true });
  for (const started = Date.now(); busy && Date.now() - started < 20_000; ) await new Promise((r) => setTimeout(r, 200));
  await Promise.race([syncWake(), new Promise((r) => setTimeout(r, 5_000))]); // leave the next wake registered (or removed, if the person asked)
  (server as unknown as Server).closeAllConnections?.(); // drop keep-alive connections so close() returns
  server.close();
  try { db.close(); } catch { /* already closed */ }
  process.exit(0);
}
process.on("SIGTERM", () => void shutdown("señal de apagado"));
process.on("SIGINT", () => void shutdown("Ctrl+C"));
