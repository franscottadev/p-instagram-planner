import { execFile } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { launchdPlist, taskXml } from "../core/wake.ts";

const run = promisify(execFile);

// Registers (or removes) the operating-system task that opens the app in the background for the next scheduled post.
// Only the desktop app knows how to launch itself, so it passes PLANNER_LAUNCH = JSON {command, args}; without it
// (npm start) there is no automatic resume.
export type Launch = { command: string; args: string[] };
export const DEFAULT_LABEL = "com.instagram-planner.wake";

export function launchFromEnv(env = process.env): Launch | null {
  try {
    const v = JSON.parse(env.PLANNER_LAUNCH ?? "null") as Launch | null;
    return v && typeof v.command === "string" && Array.isArray(v.args) ? v : null;
  } catch { return null; }
}

export const wakeSupported = (launch: Launch | null, platform = process.platform): boolean => !!launch && (platform === "darwin" || platform === "win32");

const plistPath = (label: string) => join(homedir(), "Library", "LaunchAgents", `${label}.plist`);
const uid = () => String(process.getuid?.() ?? 501);

/** `when` = open the app then; null = remove the task. Safe to call repeatedly. */
export async function applyWake(when: Date | null, launch: Launch, label = DEFAULT_LABEL, platform = process.platform): Promise<void> {
  if (platform === "darwin") {
    const file = plistPath(label);
    await run("launchctl", ["bootout", `gui/${uid()}/${label}`]).catch(() => {}); // not loaded is fine
    if (!when) { rmSync(file, { force: true }); return; }
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, launchdPlist(label, launch.command, launch.args, when));
    await run("launchctl", ["bootstrap", `gui/${uid()}`, file]);
  } else if (platform === "win32") {
    if (!when) { await run("schtasks", ["/Delete", "/TN", label, "/F"]).catch(() => {}); return; }
    const file = join(tmpdir(), `${label}.xml`);
    writeFileSync(file, Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(taskXml(launch.command, launch.args, when), "utf16le")])); // Task Scheduler wants UTF-16
    try { await run("schtasks", ["/Create", "/TN", label, "/XML", file, "/F"]); } finally { rmSync(file, { force: true }); }
  }
}

