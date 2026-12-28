// Adds one MCP server to a client's config file without touching the rest. Pure.
type Server = { command: string; args: string[]; env: Record<string, string> };

/** `{ "mcpServers": { … } }` files (Claude Desktop and most clients). Refuses a file it cannot parse. */
export function addJsonServer(text: string, name: string, server: Server): string {
  const cfg = (text.trim() ? JSON.parse(text) : {}) as { mcpServers?: Record<string, Server> };
  cfg.mcpServers = { ...cfg.mcpServers, [name]: server };
  return JSON.stringify(cfg, null, 2) + "\n";
}

/** Codex's config.toml: replaces this server's tables if present, appends them otherwise. */
export function addCodexServer(text: string, name: string, server: Server): string {
  const q = (v: string) => JSON.stringify(v); // TOML basic strings escape like JSON
  const kept: string[] = [];
  let skipping = false;
  for (const line of text.split("\n")) {
    const table = line.match(/^\s*\[\[?\s*([^\]]+?)\s*\]\]?\s*$/);
    if (table) skipping = table[1] === `mcp_servers.${name}` || table[1].startsWith(`mcp_servers.${name}.`);
    if (!skipping) kept.push(line);
  }
  const block = [`[mcp_servers.${name}]`, `command = ${q(server.command)}`, `args = [${server.args.map(q).join(", ")}]`, "", `[mcp_servers.${name}.env]`, ...Object.entries(server.env).map(([k, v]) => `${k} = ${q(v)}`)].join("\n");
  const before = kept.join("\n").trimEnd();
  return `${before}${before ? "\n\n" : ""}${block}\n`;
}

/** With `shell: true` (needed on Windows for .cmd tools) arguments are joined as they are: quote them. */
export const shellArgs = (args: string[], platform: NodeJS.Platform = process.platform): string[] => (platform === "win32" ? args.map((a) => `"${a.replace(/"/g, '\\"')}"`) : args);
