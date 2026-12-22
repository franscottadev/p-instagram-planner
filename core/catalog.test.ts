import test from "node:test";
import assert from "node:assert/strict";
import { applyRules, itemsFromCsv, itemsFromJson, parseCsv, pickFresh } from "./catalog.ts";

test("CSV: quotes, commas and newlines inside fields, BOM, semicolons", () => {
  assert.deepEqual(parseCsv('\uFEFFa,b\n"x, y","say ""hi"""\n"l1\nl2",3\n'), [["a", "b"], ["x, y", 'say "hi"'], ["l1\nl2", "3"]]);
  assert.deepEqual(parseCsv("a;b\r\n1;2\r\n"), [["a", "b"], ["1", "2"]]);
});

test("spanish headers map to fields; unknown columns land in extra; unique slugs; nameless rows skipped", () => {
  const r = itemsFromCsv("Nombre,Descripción,Link,Foto,Precio,Sabor\nPan de masa madre,Rico,https://x.test/p,https://x.test/p.jpg,$1200,salado\nPan de masa madre,Otro,,,,\n,sin nombre,,,,\n");
  assert.equal(r.skipped, 1);
  assert.deepEqual(r.items.map((i) => i.slug), ["pan-de-masa-madre", "pan-de-masa-madre-2"]);
  assert.equal(r.items[0].price, "$1200");
  assert.deepEqual(r.items[0].extra, { sabor: "salado" });
});

test("JSON list or {items}", () => {
  assert.equal(itemsFromJson('[{"name":"A"}]').items.length, 1);
  assert.equal(itemsFromJson('{"items":[{"nombre":"B"}]}').items[0].name, "B");
  assert.throws(() => itemsFromJson('{"x":1}'), /lista/);
});

test("rules: prices hidden unless allowed; only https links and images survive", () => {
  const { items } = itemsFromCsv("name,price,url,image\nA,10,http://insecure.test,https://ok.test/i.jpg\n");
  const hidden = applyRules(items, { showPrices: false })[0];
  assert.equal(hidden.price, "");
  assert.equal(hidden.url, "");
  assert.equal(hidden.image, "https://ok.test/i.jpg");
  assert.equal(applyRules(items, { showPrices: true })[0].price, "10");
});

test("pickFresh skips recent slugs", () => {
  const { items } = itemsFromCsv("name\nA\nB\nC\n");
  assert.deepEqual(pickFresh(items, ["a"], 5).map((i) => i.slug), ["b", "c"]);
});
