import test from "node:test";
import assert from "node:assert/strict";
import { parseConfig, DEFAULT_CONFIG } from "./config.ts";

test("empty object takes defaults; handle loses the @", () => {
  const c = parseConfig('{"business":{"handle":"@panaderia"}}') as typeof DEFAULT_CONFIG;
  assert.equal(c.business.handle, "panaderia");
  assert.deepEqual(c.slots, DEFAULT_CONFIG.slots);
  assert.equal(c.rules.showPrices, false);
});

test("rejects bad zone, slots, cadence, adapter and broken JSON", () => {
  for (const [json, re] of [
    ['{"timezone":"Mars/Base"}', /Zona/], ['{"slots":["9am"]}', /HH:mm/], ['{"postsPerWeek":0}', /Posts/],
    ['{"catalog":{"adapter":"x"}}', /Catálogo/], ["{nope", /JSON/],
  ] as const) assert.match((parseConfig(json) as { error: string }).error, re);
});
