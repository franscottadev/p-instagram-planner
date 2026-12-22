import { readFileSync } from "node:fs";
import { openDb } from "../server/db.ts";
import { DB_FILE } from "../server/paths.ts";
import { loadConfig } from "../server/config.ts";
import { createPost } from "../server/posts.ts";
import { prepareImage } from "../server/image-format.ts";
import { mediaHost } from "../server/services.ts";
import { parseNewPost, parseWhen } from "../core/post-core.ts";
import { lintCopy } from "../core/copy-lint.ts";
import { composeCaption } from "../core/caption.ts";

// npm run push -- post.json [--at ISO]
// post.json: {kind, caption, hashtags, files: [{path, type: "image"|"video"}], productSlugs?, plannedDate?, notes?}
// Uploads each local file to the media host (Instagram needs public URLs), then saves a DRAFT (scheduled only with --at).
process.on("uncaughtException", (e) => { console.error(`Error: ${e.message}`); process.exit(1); });
const file = process.argv[2];
if (!file) throw new Error("Uso: npm run push -- post.json [--at ISO]");
const raw = JSON.parse(readFileSync(file, "utf8"));
const config = loadConfig();

// The owner's rules apply to the final caption too, before anything is uploaded.
const problems = lintCopy(composeCaption(String(raw.caption ?? ""), raw.hashtags ?? []), config.rules);
if (problems.length) throw new Error(`El texto incumple tus reglas:\n- ${problems.join("\n- ")}`);

const host = mediaHost();
if (!host) throw new Error("Falta configurar el hosting de imágenes (Cloudinary). Ver docs/ayuda/hosting-media.md");
const media = [];
for (const f of raw.files ?? []) {
  const bytes = readFileSync(f.path);
  if (f.type === "video") media.push({ url: (await host.upload(bytes, "video/mp4")).url, type: "video" as const });
  else {
    const img = await prepareImage(bytes, { story: raw.kind === "story" });
    media.push({ url: (await host.upload(img.buffer, "image/jpeg")).url, type: "image" as const, w: img.width, h: img.height });
  }
  console.log(`subido: ${f.path}`);
}
const post = parseNewPost({ ...raw, media });
if ("error" in post) throw new Error(post.error);
const atIdx = process.argv.indexOf("--at");
let when: Date | undefined;
if (atIdx > -1) { const w = parseWhen(process.argv[atIdx + 1], new Date()); if ("error" in w) throw new Error(w.error); when = w.when; }
const r = createPost(openDb(DB_FILE), post, "agent", when);
if ("error" in r) throw new Error(r.error);
console.log(JSON.stringify({ id: r.id, status: when ? "scheduled" : "draft" }));
