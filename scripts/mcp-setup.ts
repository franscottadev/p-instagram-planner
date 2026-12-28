import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { APP_DIR, plannerHome } from "../mcp/client.ts";
import { agentSetup, electronBinary } from "../server/agent-setup.ts";
import { ensureShortcut } from "../server/shortcut.ts";
import { addCodexServer, addJsonServer, shellArgs } from "./mcp-config.ts";
import { PROJECT_TEXT } from "../core/mcp/brief.ts";

// npm run setup (after the build): registers the planner's MCP server in the agents found on this computer.
// `npm run setup -- --print` only shows the configuration.
const NAME = "instagram-planner";
const setup = agentSetup(APP_DIR, plannerHome());
if (!setup) throw new Error("Falta instalar las dependencias: corré «npm install».");
const json = JSON.stringify({ mcpServers: { [NAME]: setup } }, null, 2);
if (process.argv.includes("--print")) { console.log(json); process.exit(0); }

const home = homedir();
const done: string[] = [];
const has = (cmd: string): boolean => { try { execFileSync(cmd, ["--version"], { stdio: "ignore", shell: process.platform === "win32" }); return true; } catch { return false; } };

function edit(file: string, change: (text: string) => string): void {
  const before = existsSync(file) ? readFileSync(file, "utf8") : "";
  const after = change(before);
  if (before) copyFileSync(file, `${file}.antes-de-planner`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, after);
}

function attempt(name: string, fn: () => void): void {
  try { fn(); done.push(name); } catch (e) { console.log(`?? ${name}: no se pudo configurar (${(e as Error).message.split("\n")[0]})`); }
}

if (has("claude")) attempt("Claude Code", () => {
  const run = (args: string[]) => execFileSync("claude", shellArgs(args), { stdio: "pipe", shell: process.platform === "win32" });
  try { run(["mcp", "remove", NAME, "--scope", "user"]); } catch { /* it was not there */ }
  run(["mcp", "add", NAME, "--scope", "user", ...Object.entries(setup.env).flatMap(([k, v]) => ["-e", `${k}=${v}`]), "--", setup.command, ...setup.args]);
});

const desktopDir = process.platform === "darwin" ? join(home, "Library", "Application Support", "Claude") : process.platform === "win32" ? join(process.env.APPDATA ?? join(home, "AppData", "Roaming"), "Claude") : join(home, ".config", "Claude");
if (existsSync(desktopDir)) attempt("Claude Desktop", () => edit(join(desktopDir, "claude_desktop_config.json"), (t) => addJsonServer(t, NAME, setup)));
if (existsSync(join(home, ".codex"))) attempt("Codex", () => edit(join(home, ".codex", "config.toml"), (t) => addCodexServer(t, NAME, setup)));

// The app in Spotlight or the Start menu (the app also does this when it opens).
const bin = electronBinary(APP_DIR);
if (bin && plannerHome() === plannerHome({ ...process.env, PLANNER_HOME: undefined })) await ensureShortcut({ bin, appDir: APP_DIR }).catch((e) => console.log(`?? No se pudo crear el acceso a la app (${(e as Error).message.split("\n")[0]})`));

console.log(done.length ? `Listo: configurado en ${done.join(", ")}. Cerrá y abrí tu agente.` : "No encontré Claude Code, Claude Desktop ni Codex.");
console.log(`
Recomendado: creá en tu agente un proyecto solo para tu Instagram, así no hace falta nombrar el planner en cada pedido.
- Claude (Chat o Cowork): un proyecto nuevo, con este texto en sus instrucciones.
- Claude (Code) o ChatGPT/Codex: una carpeta nueva, por ejemplo «Mi Instagram», con este texto en un archivo CLAUDE.md (Claude) o AGENTS.md (ChatGPT/Codex).
  No uses la carpeta del planner.

${PROJECT_TEXT}`);
console.log(`\nPara otro cliente MCP, usá esta configuración:\n${json}`);
