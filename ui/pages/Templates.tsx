import { useEffect, useState } from "react";
import { api, type Template } from "../api.ts";

const FORMAT: Record<string, string> = { post: "Post o carrusel", square: "Cuadrado", story: "Historia" };
const previewUrl = (t: Template) => `/api/templates/${t.id}/preview.jpg?v=${t.version}`;
const ask = (t: Template) => `Armá ${t.format === "story" ? "una historia" : "una publicación"} con la plantilla «${t.name}» (${t.id}) sobre `;

/** Every template drawn with example text and the person's brand, so they can pick one by name. */
export function Templates({ id }: { id?: string }) {
  const [data, setData] = useState<{ templates: Template[]; canRender: boolean } | null>(null);
  const [format, setFormat] = useState("");
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState("");
  useEffect(() => { api.templates().then(setData).catch((e) => setErr((e as Error).message)); }, [id]);

  if (err) return <div className="banner bad">{err}</div>;
  if (!data) return <p className="mute">Cargando…</p>;
  const picture = (t: Template) => t.problem ? <div className="tpl-none err">{t.problem}</div>
    : !data.canRender ? <div className="tpl-none mute">La muestra se ve en la app de escritorio.</div>
    : <img loading="lazy" src={previewUrl(t)} alt={`Muestra de ${t.name}`} style={{ aspectRatio: `${t.width} / ${t.height}` }} />;

  const one = id ? data.templates.find((t) => t.id === id) : undefined;
  if (one) {
    return (
      <>
        <p><a href="#/plantillas">← Todas las plantillas</a></p>
        <div className="tpl-one">
          <div>{picture(one)}</div>
          <div>
            <h1>{one.name}</h1>
            <p>{one.description}</p>
            <p className="mute">{one.format ? FORMAT[one.format] : ""} · {one.width}×{one.height} · nombre interno: {one.id}</p>
            {one.fields && <><h3>Qué podés cambiar</h3><ul>{Object.entries(one.fields).map(([k, f]) => <li key={k}><b>{k}</b> <span className="mute">{f.type === "image" ? "foto" : f.type === "list" ? "lista" : "texto"}{f.required ? "" : " (opcional)"}{f.description ? `: ${f.description}` : ""}</span></li>)}</ul></>}
            <button className="primary" onClick={() => navigator.clipboard.writeText(ask(one)).then(() => setCopied(one.id))}>{copied === one.id ? "Copiado: pegalo a tu agente" : "Copiar pedido para tu agente"}</button>
          </div>
        </div>
      </>
    );
  }

  const formats = [...new Set(data.templates.flatMap((t) => t.format ?? []))];
  const shown = data.templates.filter((t) => !format || t.format === format);
  return (
    <>
      <h1>Plantillas</h1>
      <p className="mute">Así se ven, con tu marca y textos de ejemplo. Decile a tu agente el nombre de la que quieras, o pedile una nueva. <a href="#/ayuda/plantillas">Cómo funcionan</a></p>
      <div className="tabs">{["", ...formats].map((f) => <button key={f} className={format === f ? "on" : ""} onClick={() => setFormat(f)}>{f ? FORMAT[f] : "Todas"}</button>)}</div>
      {!shown.length && <div className="card mute">Todavía no hay plantillas.</div>}
      <div className="tpl-grid">
        {shown.map((t) => (
          <a key={t.id} className="card tpl" href={`#/plantillas/${t.id}`}>
            {picture(t)}
            <b>{t.name}</b>
            <span className="mute">{t.description}</span>
            {t.format && <span className="pill">{FORMAT[t.format]}</span>}
          </a>
        ))}
      </div>
    </>
  );
}
