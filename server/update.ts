import { execFile } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, join } from "node:path";

// Updating an installation made with git: fetch, back up the person's data, fast-forward, install, build, and go back if
// anything fails. Node built-ins only: this code runs while node_modules is being replaced.

export type Run = (cmd: string, args: string[], cwd: string) => Promise<string>;
export type Check = { current: string; latest: string; changes: string[] } | { error: string };
export type UpdateResult = { ok: boolean; message: string; from?: string; to?: string; at: string };

/** Desktop agents start the app with a minimal PATH: add the usual places of git, node and npm. */
export function toolPath(env = process.env, home = homedir()): string {
  const nvm = join(home, ".nvm", "versions", "node");
  const versions = existsSync(nvm) ? readdirSync(nvm).sort((a, b) => b.localeCompare(a, undefined, { numeric: true })).map((v) => join(nvm, v, "bin")) : [];
  const extra = process.platform === "win32" ? [] : ["/opt/homebrew/bin", "/usr/local/bin", join(home, ".volta", "bin"), ...versions, "/usr/bin", "/bin"];
  return [...new Set([...(env.PATH ?? "").split(delimiter).filter(Boolean), ...extra])].join(delimiter);
}

export const run: Run = (cmd, args, cwd) => new Promise((resolve, reject) => {
  execFile(cmd, args, { cwd, windowsHide: true, timeout: 600_000, maxBuffer: 16 * 1024 * 1024, shell: process.platform === "win32" && cmd === "npm", env: { ...process.env, PATH: toolPath(), GIT_TERMINAL_PROMPT: "0" } },
    (e, out, err) => (e ? reject(new Error(`${cmd} ${args.join(" ")}: ${(err || e.message).trim().split("\n").slice(-3).join(" ")}`)) : resolve(out.trim())));
});

/** Short hash and day of the installed version; null when it does not come from git. */
export async function currentVersion(dir: string, sh: Run = run): Promise<{ hash: string; date: string } | null> {
  if (!existsSync(join(dir, ".git"))) return null;
  try {
    const [hash, date] = (await sh("git", ["log", "-1", "--format=%h %cs"], dir)).split(" ");
    return { hash, date };
  } catch { return null; }
}

/** What an update would bring, or why this installation cannot be updated. Changes nothing but git's remote refs. */
export async function checkUpdate(dir: string, sh: Run = run): Promise<Check> {
  if (!existsSync(join(dir, ".git"))) return { error: "Esta instalación no viene de git: para actualizar, descargá la versión nueva." };
  try {
    await sh("npm", ["--version"], dir);
    await sh("git", ["fetch", "--quiet"], dir);
    const current = await sh("git", ["rev-parse", "--short", "HEAD"], dir);
    const latest = await sh("git", ["rev-parse", "--short", "@{u}"], dir);
    const changes = (await sh("git", ["log", "--format=%s", "HEAD..@{u}"], dir)).split("\n").filter(Boolean);
    if (!changes.length) return { current, latest: current, changes };
    // npm rewrites the lockfile on some machines; that is not an edit of the person's.
    const edited = (await sh("git", ["status", "--porcelain", "--untracked-files=no"], dir)).split("\n").filter((l) => l && !l.endsWith("package-lock.json"));
    if (edited.length) return { error: `Hay archivos de la app modificados a mano, no actualizo para no pisarlos:\n${edited.join("\n")}` };
    await sh("git", ["merge-base", "--is-ancestor", "HEAD", "@{u}"], dir).catch(() => { throw new Error("Esta copia tiene cambios propios que no están en la versión publicada."); });
    return { current, latest, changes };
  } catch (e) {
    return { error: `No se pudo revisar si hay una versión nueva. ${(e as Error).message}` };
  }
}

const KEEP = ["data/planner.db", "data/planner.db-wal", "data/planner.db-shm", ".env", "config", "plantillas", "skills", "notas", "series"];

/** Copies what an update could affect into <home>/backups/<stamp>/ (media is never touched). Keeps the last three. */
export function backup(home: string, stamp: string): string | null {
  const found = KEEP.filter((p) => existsSync(join(home, p)));
  if (!found.length) return null;
  const root = join(home, "backups");
  const to = join(root, stamp);
  mkdirSync(to, { recursive: true });
  for (const p of found) cpSync(join(home, p), join(to, p), { recursive: true });
  for (const old of readdirSync(root).sort().slice(0, -3)) rmSync(join(root, old), { recursive: true, force: true });
  return to;
}

/** The app must be closed. On a failure after the download, the previous version is put back. */
export async function applyUpdate(dir: string, homes: string[], sh: Run = run, now = new Date()): Promise<UpdateResult> {
  const at = now.toISOString();
  const check = await checkUpdate(dir, sh);
  if ("error" in check) return { ok: false, message: check.error, at };
  if (!check.changes.length) return { ok: true, message: "Ya estaba en la última versión.", at };
  const { current: from, latest: to } = check;
  const install = async () => { await sh("npm", ["install"], dir); await sh("npm", ["run", "build"], dir); };
  let moved = false;
  try {
    for (const home of new Set(homes)) backup(home, at.replace(/[:.]/g, "-"));
    await sh("git", ["checkout", "--", "package-lock.json"], dir);
    await sh("git", ["merge", "--ff-only", "@{u}"], dir);
    moved = true;
    await install();
    return { ok: true, message: `Actualizado (${check.changes.length} cambios).`, from, to, at };
  } catch (e) {
    let message = `No se pudo actualizar: ${(e as Error).message}`;
    // On Windows a running agent keeps the app's executable locked.
    if (process.platform === "win32" && /npm install/.test(message)) message += " Cerrá también tu agente y probá de nuevo.";
    if (moved) {
      // Safe: the tree had no edits of its own (checked above).
      try { await sh("git", ["reset", "--hard", from], dir); await install(); message += " Se volvió a la versión anterior."; }
      catch (again) { message += ` Tampoco se pudo volver atrás: ${(again as Error).message}`; }
    }
    return { ok: false, message, from, to, at };
  }
}

const lockFile = (home: string) => join(home, "update.lock");
const resultFile = (home: string) => join(home, "update.json");

export const lock = (home: string, pid: number): void => writeFileSync(lockFile(home), String(pid));
export const unlock = (home: string): void => rmSync(lockFile(home), { force: true });
export const alive = (pid: number): boolean => { try { process.kill(pid, 0); return true; } catch (e) { return (e as NodeJS.ErrnoException).code === "EPERM"; } };

/** True while an updater process is at work: nothing should start the app then. A dead updater's lock does not count. */
export function isUpdating(home: string): boolean {
  try { const pid = Number(readFileSync(lockFile(home), "utf8")); return pid > 0 && alive(pid); } catch { return false; }
}

export const saveResult = (home: string, r: UpdateResult): void => writeFileSync(resultFile(home), JSON.stringify(r, null, 2));
export function lastResult(home: string): UpdateResult | null {
  try { return JSON.parse(readFileSync(resultFile(home), "utf8")); } catch { return null; }
}
