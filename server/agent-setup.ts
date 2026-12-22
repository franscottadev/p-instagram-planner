import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { join } from "node:path";

// The command an MCP client needs to start the bridge. It runs on the app's own Electron binary (as plain Node), so
// clients that do not see the person's PATH (desktop apps) work too.

/** The Electron executable: the app itself when packaged, the one in node_modules when running from the source. */
export function electronBinary(appDir: string): string | null {
  if (process.versions.electron) {
    // Inside the app: the desktop shell tells us how it was launched; its command is the executable.
    try { return (JSON.parse(process.env.PLANNER_LAUNCH ?? "") as { command: string }).command; } catch { /* run as plain Node: fall through */ }
    return process.execPath;
  }
  if (!existsSync(join(appDir, "node_modules", "electron"))) return null;
  return createRequire(join(appDir, "package.json"))("electron") as string;
}

export function agentSetup(appDir: string, homeDir: string): { command: string; args: string[]; env: Record<string, string> } | undefined {
  const command = electronBinary(appDir);
  return command ? { command, args: [join(appDir, "mcp", "server.ts")], env: { ELECTRON_RUN_AS_NODE: "1", PLANNER_HOME: homeDir } } : undefined;
}
