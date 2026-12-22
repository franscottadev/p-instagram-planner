import { useEffect, useState } from "react";
import { api } from "../api.ts";
import { Markdown } from "../md.tsx";

export function Help({ slug }: { slug?: string }) {
  const [pages, setPages] = useState<string[]>([]);
  const [text, setText] = useState("");
  useEffect(() => { api.helpPages().then(setPages); }, []);
  useEffect(() => { setText(""); if (slug) api.help(slug).then(setText).catch(() => setText("No encontramos esa guía.")); }, [slug]);
  return (
    <>
      <h1>Ayuda</h1>
      <div className="tabs" style={{ flexWrap: "wrap" }}>{pages.map((p) => <a key={p} className="btn" href={`#/ayuda/${p}`} style={p === slug ? { background: "var(--ink)", color: "#fff" } : {}}>{p}</a>)}</div>
      {slug ? <div className="card"><Markdown text={text} /></div> : <p className="mute">Elegí una guía. Cada servicio externo tiene la suya, paso a paso.</p>}
    </>
  );
}
