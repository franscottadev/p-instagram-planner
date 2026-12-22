import test from "node:test";
import assert from "node:assert/strict";
import { validateInput } from "./validate.ts";
import { TOOLS } from "./tool-specs.ts";

const schema = { type: "object" as const, properties: { path: { type: "string" as const }, n: { type: "integer" as const }, tags: { type: "array" as const, items: { type: "string" as const } }, kind: { type: "string" as const, enum: ["a", "b"] } }, required: ["path"] };

test("validateInput reports missing and wrongly typed fields in Spanish", () => {
  assert.deepEqual(validateInput({ path: "x", n: 2, tags: ["a"], kind: "a" }, schema), []);
  assert.deepEqual(validateInput({}, schema), ["entrada.path: falta"]);
  assert.match(validateInput({ path: 3 }, schema)[0], /debe ser texto/);
  assert.match(validateInput({ path: "x", n: 1.5 }, schema)[0], /entero/);
  assert.match(validateInput({ path: "x", tags: [1] }, schema)[0], /tags\[0\]/);
  assert.match(validateInput({ path: "x", kind: "z" }, schema)[0], /uno de: a, b/);
  assert.match(validateInput("no", schema)[0], /objeto/);
});

test("tool specs are well formed: unique names, required fields exist, proposals never act by themselves", () => {
  const names = TOOLS.map((t) => t.name);
  assert.equal(new Set(names).size, names.length);
  for (const t of TOOLS) {
    assert.ok(t.description.length > 20, t.name);
    for (const r of t.schema.required ?? []) assert.ok(r in t.schema.properties, `${t.name}.${r}`);
  }
  // Nothing can publish.
  assert.ok(!names.some((n) => /publish/.test(n.replace("unschedule", ""))));
  assert.deepEqual(TOOLS.filter((t) => t.kind === "propose").map((t) => t.name).sort(), ["create_draft", "fs_delete", "fs_move", "schedule_post", "unschedule_post", "update_app"]);
});
