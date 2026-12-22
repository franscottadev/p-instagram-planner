import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { servicesStatus } from "../server/services.ts";
import { PROJECT_TEXT } from "../core/mcp/brief.ts";

test("every service points to an existing help page", () => {
  for (const s of servicesStatus()) assert.ok(existsSync(`docs/ayuda/${s.help}.md`), s.help);
});

test("help pages only link to pages that exist", () => {
  for (const f of readdirSync("docs/ayuda")) {
    for (const m of readFileSync(`docs/ayuda/${f}`, "utf8").matchAll(/\(#\/ayuda\/([a-z0-9-]+)\)/g)) assert.ok(existsSync(`docs/ayuda/${m[1]}.md`), `${f} -> ${m[1]}`);
  }
});

test("no business-specific leftovers in code, docs or skills", () => {
  const bad = /padel|padelar|urich|rioplat/i;
  const files = ["README.md", ...readdirSync("docs/ayuda").map((f) => `docs/ayuda/${f}`), ...["core", "server", "ui", "adapters", "mcp"].flatMap((d) => readdirSync(d, { recursive: true, withFileTypes: true }).filter((e) => e.isFile() && /\.(ts|tsx)$/.test(e.name) && !/\.test\.ts$/.test(e.name) && !String(e.parentPath).includes("dist")).map((e) => `${e.parentPath}/${e.name}`))];
  for (const f of files) assert.doesNotMatch(readFileSync(f, "utf8"), bad, f);
});

test("the text recommended for the person's project is the same everywhere it is printed", () => {
  for (const f of ["README.md", "docs/ayuda/conectar-tu-agente.md"]) assert.ok(readFileSync(f, "utf8").includes(PROJECT_TEXT), f);
});
