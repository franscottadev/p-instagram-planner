import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ensureShortcut, windowsShortcut } from "./shortcut.ts";

test("macOS: a launcher app that starts Electron with the project folder", { skip: process.platform === "win32" }, async () => {
  const home = mkdtempSync(join(tmpdir(), "short-"));
  const appDir = join(home, "it's a folder");
  mkdirSync(appDir);
  await ensureShortcut({ bin: "/bin/echo", appDir, platform: "darwin", home });
  const script = join(home, "Applications", "Instagram Planner.app", "Contents", "MacOS", "launch");
  assert.ok(statSync(script).mode & 0o100);
  execFileSync("/bin/sh", ["-n", script]); // quoting survives an apostrophe
});

test("macOS: an app of the same name that is not ours is left alone", async () => {
  const home = mkdtempSync(join(tmpdir(), "short-"));
  const contents = join(home, "Applications", "Instagram Planner.app", "Contents");
  mkdirSync(contents, { recursive: true });
  writeFileSync(join(contents, "Info.plist"), "otra");
  await ensureShortcut({ bin: "/bin/echo", appDir: home, platform: "darwin", home });
  assert.equal(readFileSync(join(contents, "Info.plist"), "utf8"), "otra");
});

test("Windows: paths are passed as data, not pasted into the command", () => {
  const s = windowsShortcut("C:\\x y\\electron.exe", "C:\\mi carpeta; calc", "C:\\Users\\a\\AppData\\Roaming");
  assert.ok(!s.args.join(" ").includes("calc"));
  assert.equal(s.env.PL_APP, "C:\\mi carpeta; calc");
  assert.match(s.env.PL_LINK, /Start Menu.*Instagram Planner\.lnk$/);
});
