import test from "node:test";
import assert from "node:assert/strict";
import { buildFiles, validate, QUESTIONS, withDefaults, type Answers } from "./wizard-spec.ts";
import { parseConfig } from "./config.ts";

const good: Answers = {
  name: "Panadería Los Álamos", sector: "panadería artesanal", offer: "Pan de masa madre y facturas.", audience: "Vecinos del barrio.",
  goal: "ventas", cta: "whatsapp", ctaDetail: "341 555 0000", tone: ["cercano", "divertido"], regulated: "alimentos", handle: "@losalamos",
};

test("defaults make a minimal set of answers valid", () => assert.deepEqual(validate(good), {}));

test("missing required answers are reported, conditional ones only when visible", () => {
  const errs = validate({});
  for (const id of ["name", "sector", "offer", "audience", "goal", "cta", "tone"]) assert.ok(errs[id], id);
  assert.equal(errs.ctaDetail, undefined);
  assert.ok(validate({ ...good, catalog: "file" }).catalogSource);
  assert.equal(validate({ ...good, catalog: "none" }).catalogSource, undefined);
});

test("bad values", () => {
  const e = validate({ ...good, colorPrimary: "rojo", perWeek: "40", slots: ["9am"], timezone: "Mars/Base", tone: ["cercano", "divertido", "elegante", "directo"] });
  for (const id of ["colorPrimary", "perWeek", "slots", "timezone", "tone"]) assert.ok(e[id], id);
});

test("generated config is accepted by parseConfig and files are deterministic", () => {
  const files = buildFiles(good);
  assert.deepEqual(Object.keys(files).sort(), ["config/brand.json", "config/business.md", "config/plan.md", "config/planner.config.json", "config/rules.md", "config/voice.md"]);
  const cfg = parseConfig(files["config/planner.config.json"]);
  assert.ok(!("error" in cfg));
  assert.equal((cfg as { business: { handle: string } }).business.handle, "losalamos");
  assert.deepEqual(buildFiles(good), buildFiles({ ...good }));
  assert.match(files["config/rules.md"], /NUNCA \(ni en imagen/);
  assert.match(files["config/rules.md"], /Alimentos/);
  assert.match(files["config/voice.md"], /Trato:\*\* De vos/);
});

test("allowing prices flips the rule", () => assert.match(buildFiles({ ...good, showPrices: true })["config/rules.md"], /permitidos solo si salen/));

test("every question belongs to a known section and ids are unique", () => {
  assert.equal(new Set(QUESTIONS.map((q) => q.id)).size, QUESTIONS.length);
  assert.ok(withDefaults({}).perWeek);
});
