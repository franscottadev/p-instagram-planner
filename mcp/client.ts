import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { electronBinary } from "../server/agent-setup.ts";
import { isUpdating } from "../server/update.ts";

// How the MCP bridge reaches the app: it reads runtime.json in the data folder and starts the app if it is not running.
export const APP_DIR = resolve(fileURLToPath(new URL("..", import.meta.url)));

/** Same folder Electron uses for this app (app.getPath("userData")), unless PLANNER_HOME says otherwise. */
export function plannerHome(env = process.env, platform = process.platform, home = homedir()): string {
  if (env.PLANNER_HOME) return resolve(env.PLANNER_HOME);
  const base = platform === "darwin" ? join(home, "Library", "Application Support") : platform === "win32" ? (env.APPDATA ?? join(home, "AppData", "Roaming")) : (env.XDG_CONFIG_HOME ?? join(home, ".config"));
  return join(base, "Instagram Planner");
}

async function running(home: string): Promise<string | null> {
  const file = join(home, "runtime.json");
  if (!existsSync(file)) return null;
  try {
    const { port } = JSON.parse(readFileSync(file, "utf8")) as { port: number };
    const url = `http://127.0.0.1:${port}`;
    const res = await fetch(`${url}/api/state`, { signal: AbortSignal.timeout(2000) });
    return res.ok && "configured" in ((await res.json()) as object) ? url : null;
  } catch { return null; }
}

function launch(home: string): void {
  const bin = electronBinary(APP_DIR);
  if (!bin) throw new Error("No encuentro la app. Corré «npm install» en la carpeta del proyecto.");
  const env: NodeJS.ProcessEnv = { ...process.env, PLANNER_HOME: home };
  delete env.ELECTRON_RUN_AS_NODE;
  // From the source Electron needs the project folder; the packaged app is its own entry point.
  const args = [...(existsSync(join(APP_DIR, "node_modules", "electron")) ? [APP_DIR] : []), "--mcp"];
  spawn(bin, args, { detached: true, stdio: "ignore", env }).unref();
}

/** Base URL of the running app, starting it when needed. */
export async function appUrl(home = plannerHome()): Promise<string> {
  let url = await running(home);
  if (url) return url;
  if (isUpdating(home)) throw new Error("La app se está actualizando. Probá de nuevo en un par de minutos.");
  launch(home);
  for (let i = 0; i < 120; i++) {
    await new Promise((r) => setTimeout(r, 250));
    if ((url = await running(home))) return url;
  }
  throw new Error("La app no arrancó. Abrila a mano (npm run desktop) y volvé a intentar.");
}
