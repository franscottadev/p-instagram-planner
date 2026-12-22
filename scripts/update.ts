import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { APP_DIR, plannerHome } from "../mcp/client.ts";
import { alive, applyUpdate, isUpdating, lock, saveResult, unlock } from "../server/update.ts";
import { electronBinary } from "../server/agent-setup.ts";

// npm run update: updates an installation made with git. The app itself runs it (after the person accepts the card) with
// --wait=<pids> (close first) and --reopen.
const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}`))?.split("=")[1];
const home = plannerHome();
const waitFor = (arg("wait") ?? "").split(",").map(Number).filter((p) => p > 0);
const reopen = process.argv.includes("--reopen");

if (!waitFor.length) {
  if (isUpdating(home)) { console.log("Ya hay una actualización en curso."); process.exit(1); }
  for (const h of [home, APP_DIR]) {
    const file = join(h, "runtime.json");
    if (!existsSync(file)) continue;
    const { pid } = JSON.parse(readFileSync(file, "utf8")) as { pid?: number };
    if (pid && alive(pid)) { console.log("Cerrá el planificador (ícono de la barra → Salir) y volvé a correr «npm run update»."); process.exit(1); }
  }
}

mkdirSync(home, { recursive: true });
lock(home, process.pid);
try {
  for (let i = 0; i < 240 && waitFor.some(alive); i++) await new Promise((r) => setTimeout(r, 250));
  const result = waitFor.some(alive)
    ? { ok: false, message: "La app no terminó de cerrarse; no se actualizó nada.", at: new Date().toISOString() }
    : await applyUpdate(APP_DIR, [home, APP_DIR]);
  saveResult(home, result);
  console.log(result.message);
  process.exitCode = result.ok ? 0 : 1;
} finally {
  unlock(home);
}

// Open the app again, updated or not, so the person sees what happened.
if (reopen && !waitFor.some(alive)) {
  const bin = electronBinary(APP_DIR);
  const env: NodeJS.ProcessEnv = { ...process.env, PLANNER_HOME: home };
  for (const k of ["ELECTRON_RUN_AS_NODE", "PLANNER_APP_DIR", "PLANNER_BACKGROUND", "PLANNER_LAUNCH", "NO_OPEN", "IDLE_MINUTES", "PORT"]) delete env[k];
  if (bin) spawn(bin, [APP_DIR], { detached: true, stdio: "ignore", env }).unref();
}
