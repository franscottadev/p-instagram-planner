import test from "node:test";
import assert from "node:assert/strict";
import { buildDocument, checkData, checkMarkup, fill, fixedText, sampleData, validateManifest, type Manifest, previewData } from "./template.ts";
import { DEFAULT_BRAND } from "./brand.ts";

const RULES = { showPrices: false, showDiscounts: false, showStock: false };
const manifest: Manifest = { name: "Lista", description: "", format: "post", fields: { titulo: { type: "text", required: true, maxLength: 20 }, puntos: { type: "list", maxItems: 2 }, foto: { type: "image" } } };

test("the manifest is validated and built-in names are reserved", () => {
  assert.ok("manifest" in validateManifest({ name: "A", format: "story", fields: {} }));
  const bad = validateManifest({ format: "banner", fields: { logo: { type: "image" }, x: { type: "video" } } }) as { errors: string[] };
  assert.equal(bad.errors.length, 4);
});

test("markup with scripts, handlers, remote files or unknown placeholders is refused", () => {
  assert.deepEqual(checkMarkup(manifest, "<h1>{{titulo}}</h1><ul>{{#puntos}}<li>{{.}}</li>{{/puntos}}</ul>", "@import url('https://fonts.googleapis.com/css2?family=Lora');"), []);
  for (const html of ["<script>1</script>", '<img src="x" onerror="a()">', '<img src="https://evil.test/a.png">', "<iframe></iframe>", "{{precio}}"]) assert.ok(checkMarkup(manifest, html, "").length, html);
  assert.ok(checkMarkup(manifest, "", "body{background:url(//evil.test/a.png)}").length);
});

test("data follows the fields and the content rules", () => {
  assert.deepEqual(checkData(manifest, { titulo: "Hola", puntos: ["uno"] }, RULES), []);
  assert.match(checkData(manifest, {}, RULES).join(), /Falta «titulo»/);
  assert.match(checkData(manifest, { titulo: "x".repeat(30), puntos: ["a", "b", "c"], otro: "" }, RULES).join(), /otro.*20 caracteres.*máximo 2/s);
  assert.match(checkData(manifest, { titulo: "Solo $ 500" }, RULES).join(), /precio/);
  assert.deepEqual(checkData(manifest, sampleData(manifest) as never, RULES).filter((e) => e.includes("caracteres")), []);
});

test("filling escapes everything and repeats lists", () => {
  const out = fill("{{titulo}}|{{#puntos}}[{{.}}]{{/puntos}}|{{^foto}}sin foto{{/foto}}|{{#foto}}<img src=\"{{foto}}\">{{/foto}}", { titulo: "<b>&", puntos: ["a", "{{titulo}}"] });
  assert.equal(out, "&lt;b&gt;&amp;|[a][{{titulo}}]|sin foto|");
});

test("the document has the size, the brand and a locked-down policy; fixed words are exposed for linting", () => {
  const doc = buildDocument({ format: "story", html: "<h1>{{titulo}}</h1>", css: "h1{color:var(--color-primary)}", vars: { titulo: "Hola" }, brand: DEFAULT_BRAND });
  assert.match(doc, /width:1080px;height:1920px/);
  assert.match(doc, /default-src 'none'/);
  assert.match(doc, /--color-primary:#4f46e5/);
  assert.equal(fixedText('<p class="a">Oferta {{titulo}}</p>', 'p::after{content:"2x1"}'), "Oferta 2x1");
});

test("sample: kept for text fields, refused for anything else, and wins over the placeholder", () => {
  const fields = { titulo: { type: "text" }, foto: { type: "image" } };
  const ok = validateManifest({ name: "A", format: "post", fields, sample: { titulo: "Hola" } });
  assert.ok("manifest" in ok);
  assert.deepEqual(previewData(ok.manifest), { titulo: "Hola" });
  assert.ok("errors" in validateManifest({ name: "A", format: "post", fields, sample: { foto: "x" } }));
  assert.ok("errors" in validateManifest({ name: "A", format: "post", fields, sample: { otro: "x" } }));
});
