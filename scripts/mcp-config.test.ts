import test from "node:test";
import assert from "node:assert/strict";
import { addCodexServer, addJsonServer, shellArgs } from "./mcp-config.ts";

const server = { command: "/a b/electron", args: ["/x/mcp/server.ts"], env: { PLANNER_HOME: "C:\\datos" } };

test("the JSON config keeps the other servers and settings", () => {
  const out = JSON.parse(addJsonServer('{"theme":"x","mcpServers":{"otro":{"command":"o"}}}', "p", server));
  assert.equal(out.theme, "x");
  assert.deepEqual(Object.keys(out.mcpServers), ["otro", "p"]);
  assert.throws(() => addJsonServer("{roto", "p", server));
});

test("the Codex config replaces its own tables only, and is stable", () => {
  const before = 'model = "m"\n\n[mcp_servers.p]\ncommand = "viejo"\n\n[mcp_servers.p.env]\nA = "1"\n\n[mcp_servers.otro]\ncommand = "o"\n';
  const out = addCodexServer(before, "p", server);
  assert.doesNotMatch(out, /viejo|A = "1"/);
  assert.match(out, /model = "m"[\s\S]*\[mcp_servers\.otro\][\s\S]*\[mcp_servers\.p\]/);
  assert.match(out, /PLANNER_HOME = "C:\\\\datos"/);
  assert.equal(addCodexServer(out, "p", server), out);
});

test("arguments are quoted only where the shell would split them", () => {
  assert.deepEqual(shellArgs(["PLANNER_HOME=C:\\a\\Instagram Planner"], "win32"), ['"PLANNER_HOME=C:\\a\\Instagram Planner"']);
  assert.deepEqual(shellArgs(["a b"], "darwin"), ["a b"]);
});
