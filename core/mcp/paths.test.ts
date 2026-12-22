import test from "node:test";
import assert from "node:assert/strict";
import { cleanPath, writeProblem, readProblem, isProtected } from "./paths.ts";

test("cleanPath accepts files inside the working areas and normalizes them", () => {
  assert.deepEqual(cleanPath("config/voice.md"), { path: "config/voice.md" });
  assert.deepEqual(cleanPath("./notas//ideas de abril.md"), { path: "notas/ideas de abril.md" });
  assert.deepEqual(cleanPath("out\\mi-post\\spec.json"), { path: "out/mi-post/spec.json" });
});

test("cleanPath refuses anything that leaves the working areas", () => {
  for (const bad of ["../x.md", "config/../../.env", "/etc/passwd", "C:\\Windows\\a.md", "~/a.md", ".env", "data/planner.db", "node_modules/x.json", "config/.env", "", "   ", "config/\0x", "config/a/b/c/d/e/f/g.md"]) {
    assert.ok("error" in cleanPath(bad), `debería rechazar «${bad}»`);
  }
  assert.ok("error" in cleanPath(42));
  assert.ok("error" in cleanPath("config/a:b.md"));
});

test("only text files are written, and the files the app depends on are protected", () => {
  assert.equal(writeProblem("series/consejos.json"), null);
  assert.match(writeProblem("config/planner.config.json")!, /lo usa la app/);
  assert.ok(isProtected("config/brand.json") && isProtected("config/answers.json"));
  assert.match(writeProblem("assets/logo.png")!, /Solo se pueden escribir/);
  assert.match(writeProblem("skills/run.sh")!, /Solo se pueden escribir/);
  assert.equal(readProblem("assets/logo.png"), null);
  assert.ok(readProblem("assets/tool.exe"));
});

test("html and css are writable only inside plantillas", () => {
  assert.equal(writeProblem("plantillas/portada/index.html"), null);
  assert.ok(writeProblem("notas/index.html") && writeProblem("config/x.css"));
});
