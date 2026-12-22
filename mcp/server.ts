import { randomUUID } from "node:crypto";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, GetPromptRequestSchema, ListPromptsRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { TOOLS } from "../core/mcp/tool-specs.ts";
import { INSTRUCTIONS } from "../core/mcp/brief.ts";
import { appUrl } from "./client.ts";

// The MCP server the person's agent starts (stdio). It holds no logic and no data: every call goes to the running app,
// which owns the database, the rules and the publishing. Nothing may be written to stdout except the protocol.
const session = randomUUID();
type Result = { content: string; isError?: boolean; images?: { mime: string; data: string }[] };

async function callTool(name: string, input: unknown): Promise<Result> {
  const url = await appUrl();
  const res = await fetch(`${url}/api/mcp/tool`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ session, name, input }), signal: AbortSignal.timeout(180_000) });
  return (await res.json()) as Result;
}

const server = new Server({ name: "instagram-planner", version: "0.1.0" }, { capabilities: { tools: {}, prompts: {} }, instructions: INSTRUCTIONS });

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: TOOLS.map((t) => ({ name: t.name, description: t.description, inputSchema: t.schema, annotations: { readOnlyHint: t.kind === "read", destructiveHint: false } })),
}));

server.setRequestHandler(CallToolRequestSchema, async (req) => {
  try {
    const r = await callTool(req.params.name, req.params.arguments ?? {});
    return { isError: r.isError === true, content: [{ type: "text" as const, text: r.content }, ...(r.images ?? []).map((i) => ({ type: "image" as const, data: i.data, mimeType: i.mime }))] };
  } catch (e) {
    return { isError: true, content: [{ type: "text" as const, text: e instanceof Error ? e.message : String(e) }] };
  }
});

// The person's playbooks (skills/*.md) show up as prompts in clients that support them.
const list = async (): Promise<string[]> => {
  const r = await callTool("fs_list", { path: "skills" });
  return r.isError ? [] : [...r.content.matchAll(/^(.+)\.md \(/gm)].map((m) => m[1]);
};
server.setRequestHandler(ListPromptsRequestSchema, async () => ({ prompts: (await list()).map((name) => ({ name, description: `Playbook ${name}` })) }));
server.setRequestHandler(GetPromptRequestSchema, async (req) => {
  const name = req.params.name.replace(/[^a-z0-9-]/gi, "");
  const r = await callTool("fs_read", { path: `skills/${name}.md` });
  return { messages: [{ role: "user" as const, content: { type: "text" as const, text: r.content } }] };
});

await server.connect(new StdioServerTransport());
