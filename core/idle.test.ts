import test from "node:test";
import assert from "node:assert/strict";
import { idleDecision, idleMsFromEnv } from "./idle.ts";

const base = { lastActivity: 1_000_000, idleMs: 3_600_000, busy: false };

test("keeps running until the idle time has passed", () => {
  assert.equal(idleDecision({ ...base, now: base.lastActivity + 3_599_999 }), "keep");
  assert.equal(idleDecision({ ...base, now: base.lastActivity + 3_600_000 }), "shutdown");
});

test("never shuts down mid-publish", () => {
  assert.equal(idleDecision({ ...base, busy: true, now: base.lastActivity + 99_999_999 }), "keep");
});

test("idleMs 0 disables it", () => {
  assert.equal(idleDecision({ ...base, idleMs: 0, now: base.lastActivity + 99_999_999 }), "keep");
});

test("IDLE_MINUTES parsing", () => {
  assert.equal(idleMsFromEnv("60"), 3_600_000);
  assert.equal(idleMsFromEnv("0.5"), 30_000);
  for (const v of [undefined, "", "0", "-5", "abc"]) assert.equal(idleMsFromEnv(v), 0);
});
