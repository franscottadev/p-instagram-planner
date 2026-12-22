import test from "node:test";
import assert from "node:assert/strict";
import { descendantsOf, parsePs } from "./proc.ts";

const ps = `  1     0
 10     1
 11    10
 12    10
 20    11
 30     1
garbage line
`;

test("parses ps output and finds every descendant, deepest first", () => {
  const tree = parsePs(ps);
  assert.deepEqual(descendantsOf(10, tree), [20, 11, 12]);
  assert.deepEqual(descendantsOf(30, tree), []);
  assert.deepEqual(descendantsOf(999, tree), []);
});
