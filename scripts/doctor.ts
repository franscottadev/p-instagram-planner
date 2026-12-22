import { existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createServer } from "node:net";
import { configPath } from "../server/paths.ts";

// Revisa que la máquina pueda correr el planificador y explica cómo arreglar cada cosa.
type Check = { name: string; ok: boolean; fix: string; optional?: boolean };

const has = (cmd: string, args: string[] = ["-version"]): boolean => {
  try { execFileSync(cmd, args, { stdio: "ignore" }); return true; } catch { return false; }
};

const portFree = (port: number): Promise<boolean> =>
  new Promise((resolve) => {
    const s = createServer().once("error", () => resolve(false)).once("listening", () => s.close(() => resolve(true)));
    s.listen(port, "127.0.0.1");
  });

const [major, minor] = process.versions.node.split(".").map(Number);
const port = Number(process.env.PORT ?? 4358);

const checks: Check[] = [
  { name: `Node ${process.versions.node} (se necesita 22.5 o más)`, ok: major > 22 || (major === 22 && minor >= 5), fix: "Instalá Node LTS desde https://nodejs.org" },
  { name: "node_modules instalado", ok: existsSync("node_modules"), fix: "Corré: npm install" },
  { name: "ffmpeg (opcional: para que tu agente edite videos)", ok: has("ffmpeg"), fix: "macOS: brew install ffmpeg. Windows: winget install ffmpeg", optional: true },
  { name: `Puerto ${port} libre`, ok: await portFree(port), fix: `Cerrá lo que use el puerto ${port} o cambiá PORT en .env` },
  { name: "Configuración inicial hecha", ok: existsSync(configPath("planner.config.json")), fix: "Abrí la app y completá el asistente, o corré: npm run init", optional: true },
];

let failed = 0;
for (const c of checks) {
  const mark = c.ok ? "OK " : c.optional ? "?? " : "XX ";
  console.log(`${mark} ${c.name}${c.ok ? "" : `\n     -> ${c.fix}`}`);
  if (!c.ok && !c.optional) failed++;
}
process.exit(failed ? 1 : 0);
