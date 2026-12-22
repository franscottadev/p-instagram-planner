// Publish one post. All Instagram I/O comes in through `IgClient`, so the flow (create container -> wait -> publish,
// resume after a slow reel, give up after MAX_ATTEMPTS) is tested with fakes. No framework imports.
import { captionForApi, extractId, extractStatusCode, MAX_ATTEMPTS } from "./rules.ts";
import { checkMedia, composeCaption, type PostKind } from "./caption.ts";

export type IgMedia = { url: string; type: "image" | "video" };

export type IgClient = {
  /** Creates a container and returns its id (throws on failure). `item` makes it a carousel child. */
  createContainer(a: { media?: IgMedia; caption?: string; reel?: boolean; story?: boolean; item?: boolean; children?: string[] }): Promise<string>;
  /** Container processing state (see extractStatusCode). */
  status(containerId: string): Promise<string | null>;
  /** Publishes a FINISHED container and returns the published media id. */
  publish(containerId: string): Promise<string>;
};

export type PostToPublish = {
  id: string;
  kind: PostKind;
  caption: string;
  hashtags: string[];
  media: IgMedia[];
  ig_container_id: string | null;
  attempts: number;
};

export type Outcome =
  | { state: "published"; igMediaId: string }
  | { state: "processing"; containerId: string }
  | { state: "failed"; error: string; retry: boolean };

const fail = (error: string, attempts: number, retry = true): Outcome => ({ state: "failed", error: error.slice(0, 500), retry: retry && attempts + 1 < MAX_ATTEMPTS });

export async function publishPost(p: PostToPublish, ig: IgClient): Promise<Outcome> {
  const bad = checkMedia(p.kind, p.media);
  if (bad) return fail(bad, p.attempts, false);
  const text = captionForApi(composeCaption(p.caption, p.hashtags));
  try {
    let container = p.ig_container_id;
    if (!container) {
      if (p.kind === "carousel") {
        const children: string[] = [];
        for (const m of p.media) children.push(await ig.createContainer({ media: m, item: true }));
        container = await ig.createContainer({ children, caption: text });
      } else if (p.kind === "story") {
        // Stories take no caption: whatever must be read is part of the image or video.
        container = await ig.createContainer({ media: p.media[0], story: true });
      } else {
        container = await ig.createContainer({ media: p.media[0], caption: text, reel: p.kind === "reel" });
      }
    }
    const code = await ig.status(container);
    if (code === "ERROR" || code === "EXPIRED") return fail(`Instagram rechazó el contenido (${code}).`, p.attempts);
    if (code !== "FINISHED") return { state: "processing", containerId: container };
    return { state: "published", igMediaId: await ig.publish(container) };
  } catch (err) {
    return fail(err instanceof Error ? err.message : "Error al publicar.", p.attempts);
  }
}

export { extractId, extractStatusCode };
