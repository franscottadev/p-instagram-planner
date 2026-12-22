import { composioIgClient, testComposio, type ComposioCreds } from "../adapters/publisher/composio.ts";
import { cloudinaryHost, testCloudinary, type CloudinaryCreds } from "../adapters/media-host/cloudinary.ts";
import type { MediaHost } from "../adapters/media-host/types.ts";
import type { IgClient } from "../core/publish.ts";
import { envFlag, isSet, type ServiceKey } from "./env.ts";

const e = (k: ServiceKey) => process.env[k]?.trim() ?? "";
export const composioCreds = (): ComposioCreds | null => (isSet("COMPOSIO_API_KEY") && isSet("COMPOSIO_USER_ID") && isSet("INSTAGRAM_BUSINESS_ACCOUNT_ID") ? { apiKey: e("COMPOSIO_API_KEY"), userId: e("COMPOSIO_USER_ID"), igUserId: e("INSTAGRAM_BUSINESS_ACCOUNT_ID") } : null);
export const cloudinaryCreds = (): CloudinaryCreds | null => (isSet("CLOUDINARY_CLOUD_NAME") && isSet("CLOUDINARY_API_KEY") && isSet("CLOUDINARY_API_SECRET") ? { cloudName: e("CLOUDINARY_CLOUD_NAME"), apiKey: e("CLOUDINARY_API_KEY"), apiSecret: e("CLOUDINARY_API_SECRET") } : null);

export const igClient = (): (IgClient & { permalink(id: string): Promise<string | null> }) | null => { const c = composioCreds(); return c ? composioIgClient(c) : null; };
export const mediaHost = (): MediaHost | null => { const c = cloudinaryCreds(); return c ? cloudinaryHost(c) : null; };
export const publishEnabled = (): boolean => envFlag("PUBLISH_ENABLED");

export type ServiceId = "instagram" | "media";
export type ServiceStatus = { id: ServiceId; name: string; configured: boolean; missing: string[]; help: string };

export function servicesStatus(): ServiceStatus[] {
  const missing = (keys: ServiceKey[]) => keys.filter((k) => !isSet(k));
  const mk = (id: ServiceId, name: string, keys: ServiceKey[], help: string): ServiceStatus => ({ id, name, configured: !missing(keys).length, missing: missing(keys), help });
  return [
    mk("instagram", "Instagram (Composio)", ["COMPOSIO_API_KEY", "COMPOSIO_USER_ID", "INSTAGRAM_BUSINESS_ACCOUNT_ID"], "composio"),
    mk("media", "Hosting de imágenes y videos (Cloudinary)", ["CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"], "hosting-media"),
  ];
}

/** "Probar conexión": null when it works, otherwise the reason in Spanish. */
export async function testService(id: string): Promise<string | null> {
  if (id === "instagram") { const c = composioCreds(); return c ? testComposio(c) : "Faltan datos de Composio."; }
  if (id === "media") { const c = cloudinaryCreds(); return c ? testCloudinary(c) : "Faltan datos de Cloudinary."; }
  return "Servicio desconocido.";
}
