import test from "node:test";
import assert from "node:assert/strict";
import { GUIDES, checkValue, fieldSteps, guideOf } from "./service-guides.ts";

const KEYS = ["COMPOSIO_API_KEY", "COMPOSIO_USER_ID", "INSTAGRAM_BUSINESS_ACCOUNT_ID", "CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"];

test("guides cover the services, and every key at least once", () => {
  assert.deepEqual(GUIDES.map((g) => g.id).sort(), ["instagram", "media"]);
  const keys = new Set(GUIDES.flatMap((g) => fieldSteps(g).map((s) => s.key)));
  assert.deepEqual([...keys].sort(), [...KEYS].sort());
});

test("every field has a visual with one highlighted row; step ids are unique; links are https", () => {
  for (const g of GUIDES) {
    assert.equal(new Set(g.steps.map((s) => s.id)).size, g.steps.length, g.id);
    for (const s of g.steps) {
      if (s.type === "field") assert.equal(s.mock.rows.filter((r) => r.highlight).length, 1, s.id);
      if (s.link) assert.match(s.link.url, /^https:\/\//);
    }
  }
});

test("help slugs exist as files", async () => {
  const { existsSync } = await import("node:fs");
  for (const g of GUIDES) { assert.ok(existsSync(`docs/ayuda/${g.help}.md`), g.help); for (const s of g.steps) if (s.type === "info" && s.help) assert.ok(existsSync(`docs/ayuda/${s.help}.md`), s.help); }
});

test("live checks", () => {
  const f = (id: string, k: string) => fieldSteps(guideOf(id)!).find((s) => s.key === k)!.check;
  assert.equal(checkValue(f("media", "CLOUDINARY_API_KEY"), "123456789012345").level, "ok");
  assert.equal(checkValue(f("media", "CLOUDINARY_API_KEY"), "abc").level, "warn");
  assert.equal(checkValue(f("instagram", "INSTAGRAM_BUSINESS_ACCOUNT_ID"), "17841400000000000").level, "ok");
  assert.equal(checkValue(f("media", "CLOUDINARY_CLOUD_NAME"), "dxyz123").level, "ok");
  assert.equal(checkValue(f("media", "CLOUDINARY_CLOUD_NAME"), "con espacio").level, "warn");
  assert.equal(checkValue(f("media", "CLOUDINARY_CLOUD_NAME"), "  ").level, "empty");
});
