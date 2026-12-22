import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { LOCAL_MEDIA_RE } from "../core/post-core.ts";
import { homePath } from "./paths.ts";

// The post files live here, in the person's own folder. They only go to the public host when a post is scheduled or published.
/** `PLANNER_MEDIA_DIR` lets tests keep their files out of the real folder. */
export const MEDIA_DIR = (): string => process.env.PLANNER_MEDIA_DIR || homePath("media");
export const MIME_BY_EXT: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", mp4: "video/mp4", mov: "video/quicktime" };

/** Saves bytes under media/ and returns the relative path (`media/<id>.<ext>`). */
export function saveMedia(bytes: Buffer, ext: "jpg" | "png" | "webp" | "mp4" | "mov", dir = MEDIA_DIR()): string {
  mkdirSync(dir, { recursive: true });
  const name = `${randomUUID()}.${ext}`;
  writeFileSync(join(dir, name), bytes);
  return `media/${name}`;
}

/** The file for a `media/…` path, or null when the path is not a valid local media path or the file is gone. */
export function readMedia(path: string, dir = MEDIA_DIR()): { bytes: Buffer; mime: string } | null {
  if (!LOCAL_MEDIA_RE.test(path)) return null;
  const file = join(dir, path.slice(6));
  if (!existsSync(file)) return null;
  return { bytes: readFileSync(file), mime: MIME_BY_EXT[path.slice(path.lastIndexOf(".") + 1)] };
}

export function deleteMedia(path: string, dir = MEDIA_DIR()): void {
  if (LOCAL_MEDIA_RE.test(path)) rmSync(join(dir, path.slice(6)), { force: true });
}
