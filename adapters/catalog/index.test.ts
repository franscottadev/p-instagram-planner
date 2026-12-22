import test from "node:test";
import assert from "node:assert/strict";
import { loadCatalog, sheetCsvUrl } from "./index.ts";
import { DEFAULT_CONFIG, type PlannerConfig } from "../../core/config.ts";

const cfg = (adapter: PlannerConfig["catalog"]["adapter"], source = ""): PlannerConfig => ({ ...DEFAULT_CONFIG, catalog: { adapter, options: source ? { source } : {} } });
const reply = (body: string, status = 200) => (async () => new Response(body, { status })) as unknown as typeof fetch;

test("none returns an empty catalog", async () => assert.deepEqual((await loadCatalog(cfg("none"))).items, []));

test("sheet edit link becomes a CSV export", () => {
  assert.equal(sheetCsvUrl("https://docs.google.com/spreadsheets/d/ABC_1-x/edit#gid=0"), "https://docs.google.com/spreadsheets/d/ABC_1-x/export?format=csv");
  assert.equal(sheetCsvUrl("https://docs.google.com/spreadsheets/d/ABC/edit?gid=77#gid=77"), "https://docs.google.com/spreadsheets/d/ABC/export?format=csv&gid=77");
  assert.equal(sheetCsvUrl("https://example.com/x.csv"), "https://example.com/x.csv");
});

test("google sheet: reads CSV, hides prices by default, explains HTML and HTTP errors", async () => {
  const r = await loadCatalog(cfg("google-sheet", "https://x.test/p.csv"), reply("name,price\nTorta,500\n"));
  assert.equal(r.items[0].price, "");
  await assert.rejects(loadCatalog(cfg("google-sheet", "https://x.test/p"), reply("<!DOCTYPE html><html>")), /publicada/);
  await assert.rejects(loadCatalog(cfg("google-sheet", "https://x.test/p"), reply("no", 404)), /404/);
  await assert.rejects(loadCatalog(cfg("google-sheet", "http://x.test/p")), /https/);
});

test("file errors and unsupported adapters are clear", async () => {
  await assert.rejects(loadCatalog(cfg("file", "/nope/none.csv")), /No pude leer/);
  await assert.rejects(loadCatalog(cfg("shopify", "x")), /todavía no/);
  await assert.rejects(loadCatalog(cfg("file")), /no tiene ruta/);
});
