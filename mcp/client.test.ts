import test from "node:test";
import assert from "node:assert/strict";
import { join, resolve } from "node:path";
import { plannerHome } from "./client.ts";

test("the data folder matches the desktop app's, unless overridden", () => {
  assert.equal(plannerHome({}, "darwin", "/Users/x"), join("/Users/x", "Library", "Application Support", "Instagram Planner"));
  assert.equal(plannerHome({ APPDATA: "/r" }, "win32", "/h"), join("/r", "Instagram Planner"));
  assert.equal(plannerHome({ PLANNER_HOME: "/tmp/p" }, "linux", "/h"), resolve("/tmp/p"));
});
