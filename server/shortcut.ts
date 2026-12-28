import { execFile } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

// An "Instagram Planner" entry for installations made from the source, so the app can be found in Spotlight (macOS) or
// the Start menu (Windows). Never replaces one that is not ours.

const NAME = "Instagram Planner";
const MARK = "local.instagram-planner.launcher";
const sh = (s: string) => `'${s.replace(/'/g, "'\\''")}'`;

export function macBundle(bin: string, appDir: string): { plist: string; script: string } {
  const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleName</key><string>${NAME}</string>
<key>CFBundleIdentifier</key><string>${MARK}</string>
<key>CFBundleExecutable</key><string>launch</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>LSUIElement</key><true/>
</dict></plist>
`;
  // The app is single-instance: when it is already running, this only brings its window up.
  return { plist, script: `#!/bin/sh\nnohup ${sh(bin)} ${sh(appDir)} >/dev/null 2>&1 &\n` };
}

/** Paths travel in environment variables, never inside the PowerShell code. */
export function windowsShortcut(bin: string, appDir: string, appData: string): { args: string[]; env: Record<string, string> } {
  const code = [
    "$l=(New-Object -ComObject WScript.Shell).CreateShortcut($env:PL_LINK)",
    "if((Test-Path $env:PL_LINK) -and $l.Description -ne $env:PL_MARK){exit 0}",
    "$l.TargetPath=$env:PL_BIN",
    "$l.Arguments='\"'+$env:PL_APP+'\"'",
    "$l.WorkingDirectory=$env:PL_APP",
    "$l.Description=$env:PL_MARK",
    "$l.Save()",
  ].join(";");
  return {
    args: ["-NoProfile", "-NonInteractive", "-Command", code],
    env: { PL_LINK: join(appData, "Microsoft", "Windows", "Start Menu", "Programs", `${NAME}.lnk`), PL_BIN: bin, PL_APP: appDir, PL_MARK: MARK },
  };
}

export async function ensureShortcut(o: { bin: string; appDir: string; platform?: NodeJS.Platform; home?: string }): Promise<void> {
  const platform = o.platform ?? process.platform;
  const home = o.home ?? homedir();
  if (platform === "darwin") {
    const contents = join(home, "Applications", `${NAME}.app`, "Contents");
    const info = join(contents, "Info.plist");
    if (existsSync(join(home, "Applications", `${NAME}.app`)) && !(existsSync(info) && readFileSync(info, "utf8").includes(MARK))) return;
    const { plist, script } = macBundle(o.bin, o.appDir);
    mkdirSync(join(contents, "MacOS"), { recursive: true });
    writeFileSync(info, plist);
    writeFileSync(join(contents, "MacOS", "launch"), script);
    chmodSync(join(contents, "MacOS", "launch"), 0o755);
  } else if (platform === "win32") {
    const { args, env } = windowsShortcut(o.bin, o.appDir, process.env.APPDATA ?? join(home, "AppData", "Roaming"));
    await new Promise<void>((resolve, reject) => execFile("powershell.exe", args, { env: { ...process.env, ...env }, windowsHide: true, timeout: 30_000 }, (e) => (e ? reject(e) : resolve())));
  }
}
