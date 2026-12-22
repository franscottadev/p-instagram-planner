// Automatic resume: when the app is closed, the operating system opens it again (in the background) shortly before the
// next scheduled post. Pure part: when to wake, and the text of the task definitions. The I/O is in server/wake.ts.

export const WAKE_LEAD_MS = 60_000; // open this long before the post is due
export const WAKE_RETRY_MS = 120_000; // a publish was in flight: look at it again soon

export type WakePost = { status: string; scheduled_at: string | null };

/** When the app should be opened next, or null when nothing needs it. */
export function nextWake(posts: WakePost[], now: Date, graceMs: number): Date | null {
  const t = now.getTime();
  let best: number | null = null;
  for (const p of posts) {
    let at: number;
    if (p.status === "publishing") {
      at = t + WAKE_RETRY_MS;
    } else if (p.status === "scheduled" && p.scheduled_at) {
      const due = Date.parse(p.scheduled_at);
      if (Number.isNaN(due) || t - due > graceMs) continue; // too late: it is marked lost, not published
      at = Math.max(due - WAKE_LEAD_MS, t + WAKE_LEAD_MS);
    } else continue;
    if (best === null || at < best) best = at;
  }
  return best === null ? null : new Date(best);
}

/** Calendar fields in the machine's own zone: launchd and Task Scheduler read local time, not the business time zone. */
export function localParts(d: Date): { year: number; month: number; day: number; hour: number; minute: number } {
  return { year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate(), hour: d.getHours(), minute: d.getMinutes() };
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const pad = (n: number) => String(n).padStart(2, "0");

/** macOS LaunchAgent that runs once at `when` (and, if the Mac was asleep then, as soon as it wakes). */
export function launchdPlist(label: string, command: string, args: string[], when: Date): string {
  const p = localParts(when);
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${esc(label)}</string>
  <key>ProgramArguments</key>
  <array>
${[command, ...args].map((a) => `    <string>${esc(a)}</string>`).join("\n")}
  </array>
  <key>StartCalendarInterval</key>
  <dict>
    <key>Month</key><integer>${p.month}</integer>
    <key>Day</key><integer>${p.day}</integer>
    <key>Hour</key><integer>${p.hour}</integer>
    <key>Minute</key><integer>${p.minute}</integer>
  </dict>
  <key>RunAtLoad</key><false/>
</dict>
</plist>
`;
}

/** Windows Task Scheduler definition: one-time trigger, wakes the computer, runs late if it was off at that time. */
export function taskXml(command: string, args: string[], when: Date): string {
  const p = localParts(when);
  const start = `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}:00`;
  return `<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.4" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <Triggers>
    <TimeTrigger>
      <StartBoundary>${start}</StartBoundary>
      <Enabled>true</Enabled>
    </TimeTrigger>
  </Triggers>
  <Principals>
    <Principal id="Author">
      <LogonType>InteractiveToken</LogonType>
      <RunLevel>LeastPrivilege</RunLevel>
    </Principal>
  </Principals>
  <Settings>
    <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>
    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>
    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>
    <StartWhenAvailable>true</StartWhenAvailable>
    <WakeToRun>true</WakeToRun>
    <ExecutionTimeLimit>PT4H</ExecutionTimeLimit>
    <Enabled>true</Enabled>
  </Settings>
  <Actions Context="Author">
    <Exec>
      <Command>${esc(command)}</Command>
      <Arguments>${esc(args.map((a) => (/\s/.test(a) ? `"${a}"` : a)).join(" "))}</Arguments>
    </Exec>
  </Actions>
</Task>
`;
}
