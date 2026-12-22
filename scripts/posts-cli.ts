import { readFileSync } from "node:fs";
import { openDb } from "../server/db.ts";
import { DB_FILE } from "../server/paths.ts";
import { loadConfig } from "../server/config.ts";
import { createPost, getPost, listPosts, removePost, schedulePost, unschedulePost } from "../server/posts.ts";
import { parseNewPost, parseWhen } from "../core/post-core.ts";
import { dateTimeLabel, effectiveAt } from "../core/calendar.ts";
import { describePost } from "../core/agenda.ts";

// Same database as the app, for agents and scripts. Drafts by default; scheduling needs an explicit date.
//   npm run posts -- list [status]
//   npm run posts -- create post.json [--at ISO]     post.json: {kind, caption, hashtags, media:[{url,type}], productSlugs?, plannedDate?, notes?}
//   npm run posts -- get|delete|unschedule ID
//   npm run posts -- schedule ID ISO
process.on("uncaughtException", (e) => { console.error(`Error: ${e.message}`); process.exit(1); });
loadConfig();
const db = openDb(DB_FILE);
const [cmd, a, b] = process.argv.slice(2);
const out = (v: unknown) => console.log(JSON.stringify(v, null, 2));
const must = <T extends object>(r: T | { error: string }): T => { if ("error" in r) throw new Error((r as { error: string }).error); return r; };

if (cmd === "list") {
  for (const p of listPosts(db, { status: a })) console.log(`${p.id}  ${p.status.padEnd(10)} ${p.kind.padEnd(8)} ${(effectiveAt(p) ? dateTimeLabel(effectiveAt(p) as string) : p.planned_date ?? "sin fecha").padEnd(24)} ${describePost(p).title}`);
} else if (cmd === "create") {
  const post = must(parseNewPost(JSON.parse(readFileSync(a, "utf8"))));
  const atIdx = process.argv.indexOf("--at");
  const when = atIdx > -1 ? must(parseWhen(process.argv[atIdx + 1], new Date())).when : undefined;
  out(must(createPost(db, post, "agent", when)));
} else if (cmd === "get") out(getPost(db, a));
else if (cmd === "schedule") out(must(schedulePost(db, a, must(parseWhen(b, new Date())).when)));
else if (cmd === "unschedule") out(must(unschedulePost(db, a)));
else if (cmd === "delete") out(must(removePost(db, a)));
else throw new Error("Uso: npm run posts -- list|create|get|schedule|unschedule|delete (ver el comentario de scripts/posts-cli.ts)");
