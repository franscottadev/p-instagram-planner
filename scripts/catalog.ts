import { loadConfig } from "../server/config.ts";
import { loadCatalog } from "../adapters/catalog/index.ts";

// npm run catalog [-- --limit N]: the catalog as JSON (the only source of names, links and photos for content).
process.on("uncaughtException", (e) => { console.error(`Error: ${e.message}`); process.exit(1); });
const limit = Number(process.argv[process.argv.indexOf("--limit") + 1]) || undefined;
const r = await loadCatalog(loadConfig());
console.log(JSON.stringify({ source: r.source, total: r.items.length, skipped: r.skipped, items: limit ? r.items.slice(0, limit) : r.items }, null, 2));
