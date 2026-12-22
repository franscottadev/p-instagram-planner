import test from "node:test";
import assert from "node:assert/strict";
import { launchdPlist, localParts, nextWake, taskXml, WAKE_LEAD_MS, WAKE_RETRY_MS } from "./wake.ts";

const now = new Date("2026-12-17T12:00:00Z");
const GRACE = 2 * 3600_000;
const at = (mins: number) => new Date(now.getTime() + mins * 60_000).toISOString();

test("wakes one minute before the earliest scheduled post", () => {
  const w = nextWake([{ status: "scheduled", scheduled_at: at(300) }, { status: "scheduled", scheduled_at: at(90) }, { status: "draft", scheduled_at: at(10) }], now, GRACE);
  assert.equal(w?.getTime(), now.getTime() + 90 * 60_000 - WAKE_LEAD_MS);
});

test("never schedules in the past: a post that is due within a minute wakes in a minute", () => {
  assert.equal(nextWake([{ status: "scheduled", scheduled_at: at(0.5) }], now, GRACE)?.getTime(), now.getTime() + WAKE_LEAD_MS);
  assert.equal(nextWake([{ status: "scheduled", scheduled_at: at(-30) }], now, GRACE)?.getTime(), now.getTime() + WAKE_LEAD_MS);
});

test("a post past the grace window is lost, so it does not need a wake", () => {
  assert.equal(nextWake([{ status: "scheduled", scheduled_at: at(-121) }], now, GRACE), null);
});

test("a publish in flight is looked at again soon; nothing pending means no wake", () => {
  assert.equal(nextWake([{ status: "publishing", scheduled_at: at(-5) }], now, GRACE)?.getTime(), now.getTime() + WAKE_RETRY_MS);
  assert.equal(nextWake([], now, GRACE), null);
  assert.equal(nextWake([{ status: "published", scheduled_at: at(10) }, { status: "scheduled", scheduled_at: "nonsense" }], now, GRACE), null);
});

test("launchd plist carries the command, the flag and the local calendar time", () => {
  const when = new Date(2026, 11, 17, 21, 29); // local time
  const xml = launchdPlist("com.test.wake", "/Applications/Instagram Planner.app/Contents/MacOS/Instagram Planner", ["--background"], when);
  assert.match(xml, /<string>com\.test\.wake<\/string>/);
  assert.match(xml, /<string>--background<\/string>/);
  assert.match(xml, /<key>Month<\/key><integer>12<\/integer>/);
  assert.match(xml, /<key>Day<\/key><integer>17<\/integer>/);
  assert.match(xml, /<key>Hour<\/key><integer>21<\/integer>/);
  assert.match(xml, /<key>Minute<\/key><integer>29<\/integer>/);
  assert.match(xml, /<key>RunAtLoad<\/key><false\/>/);
});

test("task xml wakes the computer and runs late if it was off; paths with spaces and symbols are safe", () => {
  const when = new Date(2026, 0, 5, 7, 3);
  const xml = taskXml("C:\\Program Files\\Planner & Co\\planner.exe", ["--background", "C:\\a b\\x"], when);
  assert.match(xml, /<StartBoundary>2026-01-05T07:03:00<\/StartBoundary>/);
  assert.match(xml, /<WakeToRun>true<\/WakeToRun>/);
  assert.match(xml, /<StartWhenAvailable>true<\/StartWhenAvailable>/);
  assert.match(xml, /Planner &amp; Co/);
  assert.match(xml, /<Arguments>--background &quot;C:\\a b\\x&quot;<\/Arguments>/);
});

test("localParts uses the machine's calendar", () => {
  assert.deepEqual(localParts(new Date(2026, 5, 9, 4, 8)), { year: 2026, month: 6, day: 9, hour: 4, minute: 8 });
});
