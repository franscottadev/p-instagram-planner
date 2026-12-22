import { useEffect, useState } from "react";
import { api, type AgentSetup } from "../api.ts";

/** The data an MCP client needs to reach this app. */
export function ConnectAgent() {
  const [s, setS] = useState<AgentSetup | null>(null);
  const [copied, setCopied] = useState("");
  useEffect(() => { api.agent.setup().then(setS).catch(() => {}); }, []);
  if (!s) return null;
  const json = JSON.stringify({ mcpServers: { "instagram-planner": s } }, null, 2);
  const q = (v: string) => `"${v.replace(/(["\\$`])/g, "\\$1")}"`;
  const cli = `claude mcp add instagram-planner --scope user ${Object.entries(s.env).map(([k, v]) => `-e ${k}=${q(v)}`).join(" ")} -- ${[s.command, ...s.args].map(q).join(" ")}`;
  const copy = (id: string, text: string) => navigator.clipboard.writeText(text).then(() => setCopied(id));
  return (
    <>
      <h2>Conectar tu agente</h2>
      <div className="card">
        <div className="mute">Creá y planificá desde tu propio agente (Claude Code, Claude Desktop, Codex u otro con MCP). La app no incluye ninguna IA. <a href="#/ayuda/conectar-tu-agente">Paso a paso</a></div>
        <div className="row" style={{ marginTop: 10 }}>
          <button className="primary" onClick={() => copy("cli", cli)}>{copied === "cli" ? "Copiado" : "Copiar comando para Claude Code"}</button>
          <button onClick={() => copy("json", json)}>{copied === "json" ? "Copiado" : "Copiar configuración (JSON)"}</button>
        </div>
        <details style={{ marginTop: 10 }}><summary className="mute" style={{ cursor: "pointer" }}>Ver</summary><pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{`${cli}\n\n${json}`}</pre></details>
      </div>
    </>
  );
}
