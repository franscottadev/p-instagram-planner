import { useEffect, useState, type ReactNode } from "react";
import { api, type Template } from "../api.ts";

const FORMAT: Record<string, string> = { post: "Post o carrusel", square: "Cuadrado", story: "Historia" };
const previewUrl = (t: Template, example: boolean) => `/api/templates/${example ? "examples/" : ""}${t.id}/preview.jpg?v=${t.version}`;
const ask = (t: Template) => `Armá ${t.format === "story" ? "una historia" : "una publicación"} con la plantilla «${t.name}» (${t.id}) sobre `;

const STYLE_LABEL = { primary: "Principal", accent: "Acento", background: "Fondo", text: "Texto" } as const;

/** What every template gets (the brand, plus the global style) and which ones differ. */
function YourStyle({ data, remove }: { data: Awaited<ReturnType<typeof api.templates>>; remove: ReactNode }) {
  const { style } = data;
  const own = data.templates.filter((t) => t.own);
  const global = (key: keyof typeof STYLE_LABEL | "font") => style.fromGlobal.includes(key) && <span className="pill">estilo global</span>;
  return (
    <div className="card">
      <div className="row"><h2 className="grow">Tu estilo</h2>{remove}</div>
      <p className="mute">{data.globalStyle ? "Tu marca, con el estilo global por encima." : "Sale de tu marca."} Vale para todas las plantillas. Para cambiarlo, pedíselo a tu agente «en todas».</p>
      <div className="swatches">
        {(Object.keys(STYLE_LABEL) as (keyof typeof STYLE_LABEL)[]).map((k) => (
          <div key={k}><span className="swatch" style={{ background: style.colors[k] }} /><b>{STYLE_LABEL[k]}</b><span className="mute">{style.colors[k]}</span>{global(k)}</div>
        ))}
        <div><span className="swatch font">Aa</span><b>Tipografía</b><span className="mute">{style.font}</span>{global("font")}</div>
      </div>
      {style.other && <p className="mute">El estilo global también cambia otras cosas (fondos, márgenes, formas): se ven en las muestras.</p>}
      {data.globalStyle && <details><summary className="mute">Ver el código del estilo global</summary><pre style={{ whiteSpace: "pre-wrap" }}>{style.css}</pre></details>}
      <p className="mute">{own.length ? <>Con estilo propio: {own.map((t, i) => <span key={t.id}>{i ? ", " : ""}<a href={`#/plantillas/${t.id}`}>{t.name}</a></span>)}.</> : "Ninguna plantilla tiene estilo propio."} <a href="#/asistente">Cambiar los colores de la marca</a></p>
    </div>
  );
}

/** Every template drawn with example text and the person's brand, so they can pick one by name. */
export function Templates({ id }: { id?: string }) {
  const [data, setData] = useState<Awaited<ReturnType<typeof api.templates>> | null>(null);
  const [format, setFormat] = useState("");
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState("");
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(""); // which button waits for its second click
  const load = () => api.templates().then(setData).catch((e) => setErr((e as Error).message));
  useEffect(() => { setRemoving(""); load(); }, [id]);
  const change = (f: () => Promise<unknown>) => { setBusy(true); setErr(""); f().catch((e) => setErr((e as Error).message)).then(load).finally(() => setBusy(false)); };

  if (!data) return err ? <div className="banner bad">{err}</div> : <p className="mute">Cargando…</p>;
  const picture = (t: Template, example = false) => t.problem ? <div className="tpl-none err">{t.problem}</div>
    : !data.canRender ? <div className="tpl-none mute">La muestra se ve en la app de escritorio.</div>
    : <img loading="lazy" src={previewUrl(t, example)} alt={`Muestra de ${t.name}`} style={{ aspectRatio: `${t.width} / ${t.height}` }} />;

  const twice = (key: string, label: string, act: () => Promise<unknown>) => (
    <button disabled={busy} onClick={() => { if (removing !== key) return setRemoving(key); setRemoving(""); change(act); }}>{removing === key ? `Confirmar: ${label.toLowerCase()}` : label}</button>
  );
  const mine = id ? data.templates.find((t) => t.id === id) : undefined;
  const one = mine ?? (id ? data.examples.find((t) => t.id === id) : undefined);
  if (one) {
    return (
      <>
        <p><a href="#/plantillas">← Todas las plantillas</a></p>
        <div className="tpl-one">
          <div>{picture(one, !mine)}</div>
          <div>
            <h1>{one.name}</h1>
            <p>{one.description}</p>
            <p className="mute">{one.format ? FORMAT[one.format] : ""} · {one.width}×{one.height} · nombre interno: {one.id}</p>
            {one.fields && <><h3>Qué podés cambiar</h3><ul>{Object.entries(one.fields).map(([k, f]) => <li key={k}><b>{k}</b> <span className="mute">{f.type === "image" ? "foto" : f.type === "list" ? "lista" : "texto"}{f.required ? "" : " (opcional)"}{f.description ? `: ${f.description}` : ""}</span></li>)}</ul></>}
            {mine?.own && <p className="mute"><span className="pill">Estilo propio</span> Tiene cambios solo suyos, que ganan sobre el estilo global.</p>}
            {err && <div className="banner bad">{err}</div>}
            {mine ? (
              <div className="row">
                <button className="primary" onClick={() => navigator.clipboard.writeText(ask(one)).then(() => setCopied(one.id))}>{copied === one.id ? "Copiado: pegalo a tu agente" : "Copiar pedido para tu agente"}</button>
                {mine.factory && twice("template", "Quitar", () => api.removeTemplate(one.id))}
                {mine.own && twice("own", "Quitar estilo propio", () => api.removeOwnStyle(one.id))}
              </div>
            ) : <button className="primary" disabled={busy} onClick={() => change(() => api.addExample(one.id))}>Agregar a mis plantillas</button>}
          </div>
        </div>
      </>
    );
  }

  const formats = [...new Set([...data.templates, ...data.examples].flatMap((t) => t.format ?? []))];
  const show = (list: Template[]) => list.filter((t) => !format || t.format === format);
  const card = (t: Template, example: boolean) => (
    <a key={t.id} className="card tpl" href={`#/plantillas/${t.id}`}>
      {picture(t, example)}
      <b>{t.name}</b>
      <span className="mute">{t.description}</span>
      {t.format && <span className="pill">{FORMAT[t.format]}</span>}
      {t.own && <span className="pill">Estilo propio</span>}
      {example && <button disabled={busy} onClick={(e) => { e.preventDefault(); change(() => api.addExample(t.id)); }}>Agregar</button>}
    </a>
  );
  return (
    <>
      <h1>Plantillas</h1>
      <p className="mute">Así se ven, con tu marca y textos de ejemplo. Decile a tu agente el nombre de la que quieras, o pedile una nueva. <a href="#/ayuda/plantillas">Cómo funcionan</a></p>
      {err && <div className="banner bad">{err}</div>}
      <div className="tabs">{["", ...formats].map((f) => <button key={f} className={format === f ? "on" : ""} onClick={() => setFormat(f)}>{f ? FORMAT[f] : "Todas"}</button>)}</div>
      <YourStyle data={data} remove={data.globalStyle && twice("global", "Quitar estilo global", api.removeGlobalStyle)} />
      <h2>Las tuyas</h2>
      {!show(data.templates).length && <div className="card mute">Todavía no hay. Agregá alguna de ejemplo o pedile a tu agente que diseñe una.</div>}
      <div className="tpl-grid">{show(data.templates).map((t) => card(t, false))}</div>
      {data.examples.length > 0 && (
        <>
          <div className="row"><h2 className="grow">De ejemplo</h2><button disabled={busy} onClick={() => change(async () => { for (const t of data.examples) await api.addExample(t.id); })}>Agregar todas</button></div>
          <p className="mute">Son opcionales: agregá las que te sirvan. Las podés quitar después.</p>
          <div className="tpl-grid">{show(data.examples).map((t) => card(t, true))}</div>
        </>
      )}
    </>
  );
}
