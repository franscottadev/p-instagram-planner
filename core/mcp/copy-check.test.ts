import test from "node:test";
import assert from "node:assert/strict";
import { cleanCopy, copyReport, slopHits } from "./copy-check.ts";

const rules = { showPrices: false, showDiscounts: false, showStock: false };

test("copyReport blocks rule breaks, links and too many hashtags", () => {
  const r = copyReport({ caption: "Ahora $5000 con 20% off. Mirá https://x.com", hashtags: ["a", "b", "c", "d", "e", "f"], rules });
  assert.ok(r.problems.some((p) => /precio/.test(p)));
  assert.ok(r.problems.some((p) => /descuento/.test(p)));
  assert.ok(r.problems.some((p) => /link/.test(p)));
  assert.ok(r.problems.some((p) => /hashtags/.test(p)));
});

test("copyReport only advises about machine-sounding text, and allows what the owner allowed", () => {
  const r = copyReport({ caption: "Sumérgete en un mundo de posibilidades — hoy.", hashtags: [], rules });
  assert.deepEqual(r.problems, []);
  assert.ok(r.tips.some((t) => /rayas largas/.test(t)));
  assert.ok(r.tips.some((t) => /genérico/.test(t)));
  assert.deepEqual(copyReport({ caption: "Desde $5000", hashtags: [], rules: { ...rules, showPrices: true } }).problems, []);
});

test("stories carry no caption: the report says so; long first lines get a tip", () => {
  assert.ok(copyReport({ caption: "texto", hashtags: [], rules, story: true }).tips.some((t) => /historias/.test(t)));
  assert.ok(copyReport({ caption: "a".repeat(200), hashtags: [], rules }).tips.some((t) => /125/.test(t)));
});

test("cleanCopy removes invisible characters and long dashes", () => {
  assert.equal(cleanCopy("Hola\u200B mundo — adiós\u00A0amigo"), "Hola mundo, adiós amigo");
  assert.deepEqual(slopHits("Eleva tu juego"), ["eleva tu"]);
});
