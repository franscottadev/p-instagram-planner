import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { applyUpdate, backup, checkUpdate, currentVersion, isUpdating, lock, run, unlock, type Run } from "./update.ts";

const git = (cwd: string, ...args: string[]) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", ...args], { cwd, stdio: "pipe" }).toString().trim();

/** A published repo, an installed clone of it and the person's data folder. */
function setup() {
  const base = mkdtempSync(join(tmpdir(), "upd-"));
  const origin = join(base, "origin");
  const app = join(base, "app");
  const home = join(base, "home");
  mkdirSync(origin);
  mkdirSync(join(home, "config"), { recursive: true });
  writeFileSync(join(home, "config", "brand.json"), "{}");
  git(origin, "init", "-q", "-b", "main");
  const publish = (file: string, text: string) => { writeFileSync(join(origin, file), text); git(origin, "add", "."); git(origin, "commit", "-qm", `cambia ${file}`); };
  publish("app.txt", "uno");
  publish("package-lock.json", "{}");
  git(base, "clone", "-q", origin, app);
  const calls: string[] = [];
  const sh = (failBuild = false): Run => async (cmd, args, cwd) => {
    if (cmd !== "npm") return run(cmd, args, cwd);
    calls.push(args.join(" "));
    if (failBuild && args[1] === "build" && readFileSync(join(app, "app.txt"), "utf8") === "dos") throw new Error("falló el build");
    return "";
  };
  return { app, home, publish, sh, calls };
}

test("up to date: nothing is installed or copied", async () => {
  const t = setup();
  const r = await applyUpdate(t.app, [t.home], t.sh());
  assert.ok(r.ok, r.message);
  assert.deepEqual(t.calls, ["--version"]);
  assert.ok(!existsSync(join(t.home, "backups")));
});

test("a new version: listed, data copied, downloaded, installed and built", async () => {
  const t = setup();
  t.publish("app.txt", "dos");
  const c = await checkUpdate(t.app, t.sh());
  assert.ok(!("error" in c));
  assert.deepEqual(c.changes, ["cambia app.txt"]);
  assert.equal(readFileSync(join(t.app, "app.txt"), "utf8"), "uno");
  writeFileSync(join(t.app, "package-lock.json"), '{"local":true}');
  const r = await applyUpdate(t.app, [t.home, t.home], t.sh());
  assert.ok(r.ok, r.message);
  assert.equal(readFileSync(join(t.app, "app.txt"), "utf8"), "dos");
  assert.deepEqual(t.calls.slice(-2), ["install", "run build"]);
  const [copy] = readdirSync(join(t.home, "backups"));
  assert.ok(existsSync(join(t.home, "backups", copy, "config", "brand.json")));
});

test("edited files or own commits: refused, nothing changes", async () => {
  const t = setup();
  t.publish("app.txt", "dos");
  writeFileSync(join(t.app, "app.txt"), "mío");
  const edited = await applyUpdate(t.app, [t.home], t.sh());
  assert.match(edited.message, /modificados a mano/);
  assert.equal(readFileSync(join(t.app, "app.txt"), "utf8"), "mío");
  git(t.app, "commit", "-qam", "propio");
  const diverged = await applyUpdate(t.app, [t.home], t.sh());
  assert.ok(!diverged.ok);
  assert.match(diverged.message, /cambios propios/);
});

test("a failed build goes back to the previous version", async () => {
  const t = setup();
  t.publish("app.txt", "dos");
  const r = await applyUpdate(t.app, [t.home], t.sh(true));
  assert.ok(!r.ok);
  assert.match(r.message, /versión anterior/);
  assert.equal(readFileSync(join(t.app, "app.txt"), "utf8"), "uno");
});

test("only the last three copies are kept; a dead updater's lock does not count", () => {
  const t = setup();
  for (const stamp of ["1", "2", "3", "4"]) backup(t.home, stamp);
  assert.deepEqual(readdirSync(join(t.home, "backups")), ["2", "3", "4"]);
  lock(t.home, process.pid);
  assert.ok(isUpdating(t.home));
  lock(t.home, 999_999_999);
  assert.ok(!isUpdating(t.home));
  unlock(t.home);
  assert.ok(!isUpdating(t.home));
});

test("the installed version is its hash and day", async () => {
  const t = setup();
  const v = await currentVersion(t.app);
  assert.match(v!.hash, /^[0-9a-f]{7,}$/);
  assert.match(v!.date, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(await currentVersion(t.home), null);
});
