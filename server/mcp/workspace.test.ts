import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, readFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Workspace } from "./workspace.ts";

function setup() {
  const base = mkdtempSync(join(tmpdir(), "ws-"));
  const root = join(base, "home");
  mkdirSync(root);
  const ws = new Workspace(root, join(base, "historial"));
  ws.ensure();
  return { base, root, ws, done: () => rmSync(base, { recursive: true, force: true }) };
}

test("the working areas exist and nothing else is listed", () => {
  const { ws, done } = setup();
  const top = ws.list() as { name: string }[];
  assert.deepEqual(top.map((e) => e.name), ["config", "series", "plantillas", "skills", "notas", "assets", "out"]);
  assert.ok("error" in (ws.list("data") as object));
  done();
});

test("write, read, edit and undo keep a copy of what was there", () => {
  const { ws, done } = setup();
  const a = ws.write("notas/ideas.md", "uno\ndos\n") as { snapshot: string | null; existed: boolean };
  assert.equal(a.existed, false);
  assert.equal(a.snapshot, null);
  const e = ws.edit("notas/ideas.md", "dos", "tres") as { snapshot: string };
  assert.equal((ws.read("notas/ideas.md") as { text: string }).text, "uno\ntres\n");
  assert.ok(e.snapshot);
  assert.deepEqual(ws.undo("edit", "notas/ideas.md", null, e.snapshot), { ok: true });
  assert.equal((ws.read("notas/ideas.md") as { text: string }).text, "uno\ndos\n");
  assert.deepEqual(ws.undo("create", "notas/ideas.md", null, null), { ok: true });
  assert.equal(ws.exists("notas/ideas.md"), false);
  done();
});

test("edit demands one exact match", () => {
  const { ws, done } = setup();
  ws.write("notas/a.md", "x x y");
  assert.match((ws.edit("notas/a.md", "x", "z") as { error: string }).error, /2 veces/);
  assert.match((ws.edit("notas/a.md", "q", "z") as { error: string }).error, /No encontré/);
  assert.ok("rel" in ws.edit("notas/a.md", "y", "z"));
  done();
});

test("delete and move keep a copy and can be undone", () => {
  const { ws, done } = setup();
  ws.write("series/a.json", '{"n":1}');
  const d = ws.remove("series/a.json") as { snapshot: string };
  assert.equal(ws.exists("series/a.json"), false);
  assert.deepEqual(ws.undo("delete", "series/a.json", null, d.snapshot), { ok: true });
  assert.equal((ws.read("series/a.json") as { text: string }).text, '{"n":1}');
  assert.deepEqual(ws.move("series/a.json", "series/b.json"), { from: "series/a.json", to: "series/b.json" });
  assert.deepEqual(ws.undo("move", "series/a.json", "series/b.json", null), { ok: true });
  assert.ok(ws.exists("series/a.json") && !ws.exists("series/b.json"));
  done();
});

test("escapes are refused: dot-dot, absolute paths, the database, .env, symlinks", () => {
  const { base, root, ws, done } = setup();
  writeFileSync(join(base, "secreto.md"), "no");
  mkdirSync(join(root, "data"));
  writeFileSync(join(root, ".env"), "KEY=1");
  symlinkSync(base, join(root, "notas", "afuera"));
  symlinkSync(join(base, "secreto.md"), join(root, "notas", "enlace.md"));
  for (const bad of ["../secreto.md", "/etc/hosts", "data/planner.db", ".env", "notas/afuera/secreto.md", "notas/enlace.md"]) {
    assert.ok("error" in (ws.read(bad) as object), `read ${bad}`);
    assert.ok("error" in (ws.write(bad, "x") as object), `write ${bad}`);
  }
  assert.ok("error" in (ws.write("notas/afuera/nuevo.md", "x") as object), "a symlinked folder cannot receive files");
  assert.equal(existsSync(join(base, "nuevo.md")), false);
  assert.equal(readFileSync(join(base, "secreto.md"), "utf8"), "no");
  done();
});

test("protected config files are readable but not writable; json must parse; size is capped", () => {
  const { root, ws, done } = setup();
  writeFileSync(join(root, "config", "planner.config.json"), "{}");
  assert.ok("text" in (ws.read("config/planner.config.json") as object));
  assert.ok("error" in (ws.write("config/planner.config.json", "{}") as object));
  assert.ok("error" in (ws.remove("config/planner.config.json") as object));
  assert.ok("error" in (ws.write("series/x.json", "{no") as object));
  assert.ok("error" in (ws.write("notas/x.md", "a".repeat(300_000)) as object));
  assert.ok("error" in (ws.write("notas/x.exe", "a") as object));
  done();
});

test("seedSkills updates untouched playbooks and keeps the person's edits", () => {
  const { base, ws, done } = setup();
  const src = join(base, "src");
  mkdirSync(src);
  writeFileSync(join(src, "plan.md"), "# Plan v1");
  writeFileSync(join(src, "post.md"), "# Post v1");
  assert.deepEqual(ws.seedSkills(src).sort(), ["plan.md", "post.md"]);
  ws.write("skills/plan.md", "# Plan editado por mí");
  writeFileSync(join(src, "plan.md"), "# Plan v2");
  writeFileSync(join(src, "post.md"), "# Post v2");
  assert.deepEqual(ws.seedSkills(src), ["post.md"]);
  assert.equal((ws.read("skills/plan.md") as { text: string }).text, "# Plan editado por mí");
  assert.equal((ws.read("skills/post.md") as { text: string }).text, "# Post v2");
  done();
});

test("search finds text across areas", () => {
  const { ws, done } = setup();
  ws.write("notas/a.md", "La Marca importa\notra línea");
  ws.write("series/b.json", '{"t":"marca"}');
  const hits = ws.search("marca") as { rel: string }[];
  assert.deepEqual(hits.map((h) => h.rel).sort(), ["notas/a.md", "series/b.json"]);
  done();
});

test("old playbooks with no record are set aside, the person's own files stay", () => {
  const { base, root, ws, done } = setup();
  const src = join(base, "src");
  mkdirSync(src);
  writeFileSync(join(src, "carrusel.md"), "# Nuevo: template_render");
  writeFileSync(join(root, "skills", "carrusel.md"), "# Viejo: render_carousel");
  writeFileSync(join(root, "skills", "mio.md"), "# Mío");
  assert.deepEqual(ws.seedSkills(src), ["carrusel.md"]);
  assert.match(readFileSync(join(root, "skills", "carrusel.md.anterior"), "utf8"), /Viejo/);
  assert.ok(existsSync(join(root, "skills", "mio.md")));
  done();
});

test("refreshTemplates adds example text to untouched starters only", () => {
  const { base, root, ws, done } = setup();
  const src = join(base, "starters");
  for (const id of ["a", "b"]) {
    mkdirSync(join(src, id), { recursive: true });
    writeFileSync(join(src, id, "plantilla.json"), '{"name":"N","sample":{"t":"x"}}');
    mkdirSync(join(root, "plantillas", id), { recursive: true });
  }
  writeFileSync(join(root, "plantillas", "a", "plantilla.json"), '{ "name": "N" }');
  writeFileSync(join(root, "plantillas", "b", "plantilla.json"), '{"name":"Mía"}');
  ws.refreshTemplates(src);
  assert.ok(!existsSync(join(root, "plantillas", "c")));
  assert.match(readFileSync(join(root, "plantillas", "a", "plantilla.json"), "utf8"), /sample/);
  assert.doesNotMatch(readFileSync(join(root, "plantillas", "b", "plantilla.json"), "utf8"), /sample/);
  done();
});
