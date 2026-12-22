import test from "node:test";
import assert from "node:assert/strict";
import { mergeEnv } from "./env.ts";

test("replaces existing keys, keeps comments, appends new ones, quotes odd values", () => {
  const out = mergeEnv("# nota\nA_KEY=old\nOTHER=1\n", { A_KEY: "new", B_KEY: "con espacio" });
  assert.equal(out, '# nota\nA_KEY=new\nOTHER=1\nB_KEY="con espacio"\n');
});
test("empty input", () => assert.equal(mergeEnv("", { X: "1" }), "X=1\n"));
