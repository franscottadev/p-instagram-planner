import test from "node:test";
import assert from "node:assert/strict";
import { cloudinaryHost, sign, testCloudinary } from "./cloudinary.ts";

test("signature matches Cloudinary's documented example", () => {
  // From Cloudinary docs: "eager=w_400,h_300,c_pad|w_260,h_200,c_crop&public_id=sample_image&timestamp=1315060510" + secret
  assert.equal(sign({ timestamp: 1315060510, public_id: "sample_image", eager: "w_400,h_300,c_pad|w_260,h_200,c_crop" }, "abcd"), "bfd09f95f331f558cbd1320e67aa8d488770583e");
});

test("upload posts a signed form and returns the secure url", async () => {
  let url = "", form: FormData | null = null;
  const fake = (async (u: string, init: { body: FormData }) => { url = u; form = init.body; return new Response(JSON.stringify({ secure_url: "https://res.cloudinary.com/x/image/upload/a.jpg", public_id: "a" }), { status: 200 }); }) as unknown as typeof fetch;
  const host = cloudinaryHost({ cloudName: "demo", apiKey: "k", apiSecret: "s" }, fake);
  const out = await host.upload(Buffer.from("x"), "image/jpeg");
  assert.equal(out.url, "https://res.cloudinary.com/x/image/upload/a.jpg");
  assert.equal(url, "https://api.cloudinary.com/v1_1/demo/image/upload");
  assert.ok((form as unknown as FormData).get("signature"));
  assert.equal((form as unknown as FormData).get("api_key"), "k");
});

test("errors read in Spanish", async () => {
  const f = (async () => new Response("{}", { status: 401 })) as unknown as typeof fetch;
  assert.match((await testCloudinary({ cloudName: "d", apiKey: "k", apiSecret: "s" }, f)) ?? "", /rechazó/);
  const ok = (async () => new Response("{}", { status: 200 })) as unknown as typeof fetch;
  assert.equal(await testCloudinary({ cloudName: "d", apiKey: "k", apiSecret: "s" }, ok), null);
});
