import { execFile, execFileSync } from "node:child_process";

// Process-tree helpers for a clean exit: the server may have spawned helper processes and we must not leave it behind.

/** `ps -A -o pid=,ppid=` output -> map of parent pid to its direct children. */
export function parsePs(out: string): Map<number, number[]> {
  const children = new Map<number, number[]>();
  for (const line of out.split("\n")) {
    const m = line.trim().match(/^(\d+)\s+(\d+)$/);
    if (!m) continue;
    const [pid, ppid] = [Number(m[1]), Number(m[2])];
    children.set(ppid, [...(children.get(ppid) ?? []), pid]);
  }
  return children;
}

/** Every descendant of `root`, deepest first (so children die before their parents). */
export function descendantsOf(root: number, children: Map<number, number[]>): number[] {
  const out: number[] = [];
  const walk = (pid: number) => { for (const c of children.get(pid) ?? []) { walk(c); out.push(c); } };
  walk(root);
  return out;
}

/** Kills a process and everything below it. Safe to call on a process that is already gone. */
export function killTree(pid: number): void {
  if (process.platform === "win32") {
    execFile("taskkill", ["/PID", String(pid), "/T", "/F"], () => {});
    return;
  }
  let pids: number[] = [];
  try { pids = descendantsOf(pid, parsePs(execFileSync("ps", ["-A", "-o", "pid=,ppid="], { encoding: "utf8" }))); } catch { /* no ps: kill just the root */ }
  for (const p of [...pids, pid]) { try { process.kill(p, "SIGKILL"); } catch { /* already gone */ } }
}
