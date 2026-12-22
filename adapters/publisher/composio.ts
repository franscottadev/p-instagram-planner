import { Composio } from "@composio/core";
import { extractId, extractPermalink, extractStatusCode } from "../../core/rules.ts";
import type { IgClient } from "../../core/publish.ts";

// Instagram through Composio (managed OAuth, so no Meta app of our own). Direct tool calls, no model in the loop.
export type ComposioCreds = { apiKey: string; userId: string; igUserId: string };

export function composioIgClient({ apiKey, userId, igUserId }: ComposioCreds): IgClient & { permalink(igMediaId: string): Promise<string | null> } {
  const composio = new Composio({ apiKey });
  const exec = (slug: string, args: Record<string, unknown>) => composio.tools.execute(slug, { userId, arguments: args, dangerouslySkipVersionCheck: true });
  const run = async (slug: string, args: Record<string, unknown>) => {
    const res = await exec(slug, args);
    if (!res.successful) throw new Error(res.error ?? `${slug} falló`);
    return res.data;
  };
  return {
    async createContainer({ media, caption, reel, story, item, children }) {
      const args: Record<string, unknown> = { ig_user_id: igUserId };
      if (caption) args.caption = caption;
      if (children) Object.assign(args, { media_type: "CAROUSEL", children });
      if (media) args[media.type === "video" ? "video_url" : "image_url"] = media.url;
      // share_to_feed: without it a reel shows up only in the Reels tab, not in the profile grid.
      if (reel) Object.assign(args, { media_type: "REELS", share_to_feed: true });
      if (story) args.media_type = "STORIES";
      if (item) args.is_carousel_item = true;
      const id = extractId(await run("INSTAGRAM_POST_IG_USER_MEDIA", args));
      if (!id) throw new Error("Composio no devolvió el id del contenedor.");
      return id;
    },
    async status(containerId) {
      return extractStatusCode(await run("INSTAGRAM_GET_POST_STATUS", { creation_id: containerId }));
    },
    async publish(containerId) {
      const id = extractId(await run("INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH", { ig_user_id: igUserId, creation_id: containerId, max_wait_seconds: 30 }));
      if (!id) throw new Error("Composio no devolvió el id del post publicado.");
      return id;
    },
    async permalink(igMediaId) {
      try {
        const res = await exec("INSTAGRAM_GET_IG_MEDIA", { ig_media_id: igMediaId, fields: "permalink" });
        return res.successful ? extractPermalink(res.data) : null;
      } catch {
        return null;
      }
    },
  };
}

/** "Probar conexión": reads the account's latest media. Returns null when it works, otherwise the reason in Spanish. */
export async function testComposio(creds: ComposioCreds): Promise<string | null> {
  try {
    const composio = new Composio({ apiKey: creds.apiKey });
    const res = await composio.tools.execute("INSTAGRAM_GET_IG_USER_MEDIA", { userId: creds.userId, arguments: { ig_user_id: creds.igUserId, limit: 1, fields: "id" }, dangerouslySkipVersionCheck: true });
    return res.successful ? null : `Composio respondió: ${res.error ?? "error desconocido"}`;
  } catch (e) {
    return e instanceof Error ? `No se pudo conectar: ${e.message}` : "No se pudo conectar.";
  }
}
