import { createHash } from "node:crypto";
import type { HostedMedia, MediaHost } from "./types.ts";

export type CloudinaryCreds = { cloudName: string; apiKey: string; apiSecret: string };

/** Cloudinary signature: sha1 of the sorted "k=v" params joined with & plus the secret (file and api_key are not signed). */
export function sign(params: Record<string, string | number>, secret: string): string {
  const base = Object.keys(params).sort().map((k) => `${k}=${params[k]}`).join("&");
  return createHash("sha1").update(base + secret).digest("hex");
}

export function cloudinaryHost({ cloudName, apiKey, apiSecret }: CloudinaryCreds, fetchFn: typeof fetch = fetch): MediaHost {
  const call = async (action: "upload" | "destroy", resource: "image" | "video", fields: Record<string, string | number>, file?: { bytes: Buffer; type: string }) => {
    const timestamp = Math.floor(Date.now() / 1000);
    const signed = { ...fields, timestamp };
    const form = new FormData();
    for (const [k, v] of Object.entries(signed)) form.set(k, String(v));
    form.set("api_key", apiKey);
    form.set("signature", sign(signed, apiSecret));
    if (file) form.set("file", new Blob([new Uint8Array(file.bytes)], { type: file.type }), "media");
    const res = await fetchFn(`https://api.cloudinary.com/v1_1/${cloudName}/${resource}/${action}`, { method: "POST", body: form });
    const json = (await res.json().catch(() => ({}))) as { secure_url?: string; public_id?: string; error?: { message?: string } };
    if (!res.ok) throw new Error(`Cloudinary: ${json.error?.message ?? res.status}`);
    return json;
  };
  const resourceOf = (type: string): "image" | "video" => (type.startsWith("video/") ? "video" : "image");
  return {
    name: "cloudinary",
    async upload(bytes, contentType) {
      const json = await call("upload", resourceOf(contentType), {}, { bytes, type: contentType });
      if (!json.secure_url) throw new Error("Cloudinary no devolvió la URL.");
      return { url: json.secure_url, publicId: json.public_id };
    },
    async remove(media: HostedMedia) {
      if (!media.publicId) return;
      await call("destroy", /\/video\/upload\//.test(media.url) ? "video" : "image", { public_id: media.publicId });
    },
  };
}

/** "Probar conexión": a signed ping to the Admin API root. Null when it works. */
export async function testCloudinary(creds: CloudinaryCreds, fetchFn: typeof fetch = fetch): Promise<string | null> {
  try {
    const auth = Buffer.from(`${creds.apiKey}:${creds.apiSecret}`).toString("base64");
    const res = await fetchFn(`https://api.cloudinary.com/v1_1/${creds.cloudName}/usage`, { headers: { authorization: `Basic ${auth}` } });
    if (res.ok) return null;
    return res.status === 401 ? "Cloudinary rechazó las credenciales (revisá API key y secret)." : res.status === 404 ? "No existe ese cloud name." : `Cloudinary respondió ${res.status}.`;
  } catch {
    return "No se pudo conectar con Cloudinary.";
  }
}
