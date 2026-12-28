import { useEffect, useState } from "react";
import { api, type AgentChange, type AgentProposal, type FileEntry } from "../api.ts";
import { PostPreview, type Account } from "../components/PostPreview.tsx";
import type { PostRow } from "../../server/posts.ts";
import { mediaSrc } from "../../core/post-core.ts";
import { dateTimeLabel, fromLocalInput, toLocalInput } from "../../core/calendar.ts";

/** What the agent proposed (nothing happens until a click here), the files it changed and its working folder. */
export function Pending({ onChange, account }: { onChange: () => void; account: Account }) {
  const [data, setData] = useState<Awaited<ReturnType<typeof api.agent.pending>> | null>(null);
  const [files, setFiles] = useState<{ path: string; entries: FileEntry[] } | null>(null);
  const [err, setErr] = useState("");
  const load = () => api.agent.pending().then(setData).catch((e) => setErr((e as Error).message));
  useEffect(() => { load(); const t = setInterval(load, 4000); return () => clearInterval(t); }, []);
  const after = () => { load(); onChange(); };
  const showFiles = async (path = "") => setFiles({ path, entries: await api.agent.files(path || undefined).catch(() => []) });

  if (!data) return <p className="mute">Cargando…</p>;
  const pending = data.proposals.filter((p) => p.status === "pending");
  const resolved = data.proposals.filter((p) => p.status !== "pending").slice(0, 10);
  return (
    <>
      <h1>Pendientes</h1>
      <p className="mute">Lo que tu agente propone queda acá. Nada se guarda como borrador, se programa ni se borra sin tu clic. <a href="#/ayuda/conectar-tu-agente">Cómo conectar tu agente</a></p>
      {err && <div className="banner bad">{err}</div>}
      {data.update && Date.now() - Date.parse(data.update.at) < 86_400_000 && <div className={data.update.ok ? "card mute" : "banner bad"}>{data.update.message}{data.update.ok && " Reiniciá tu agente para que vea las funciones nuevas."}</div>}
      {!pending.length && <div className="card mute">No hay nada esperando tu respuesta.</div>}
      {pending.map((p) => <ProposalCard key={p.id} p={p} account={account} onDone={after} onErr={setErr} />)}
      {resolved.length > 0 && <><h2>Resueltas</h2>{resolved.map((p) => <ProposalCard key={p.id} p={p} account={account} onDone={after} onErr={setErr} />)}</>}
      {data.changes.length > 0 && <><h2>Cambios en tus archivos</h2><div className="card">{data.changes.map((c) => <ChangeRow key={c.id} c={c} onDone={after} onErr={setErr} />)}</div></>}
      <p><button onClick={() => showFiles()}>Ver la carpeta de trabajo</button></p>
      {files && <FilesPanel files={files} onOpen={showFiles} onClose={() => setFiles(null)} />}
    </>
  );
}

const OP: Record<string, string> = { create: "Creó", edit: "Editó", delete: "Borró", move: "Movió" };
function ChangeRow({ c, onDone, onErr }: { c: AgentChange; onDone: () => void; onErr: (m: string) => void }) {
  const undo = async () => { try { await api.agent.undo(c.id); onDone(); } catch (e) { onErr((e as Error).message); } };
  return (
    <div className="row" style={{ marginTop: 8 }}>
      <span className="grow">📄 {OP[c.op]} <code>{c.path}{c.to_path ? ` → ${c.to_path}` : ""}</code>{c.undone && <span className="mute"> · deshecho</span>}</span>
      {!c.undone && <button onClick={undo}>Deshacer</button>}
    </div>
  );
}

const STATUS: Record<string, string> = { accepted: "Aceptado", rejected: "Rechazado", failed: "No se pudo" };
const TITLE: Record<string, string> = { schedule_post: "Programar un post", unschedule_post: "Volver un post a borrador", fs_delete: "Borrar un archivo", fs_move: "Mover un archivo", fs_overwrite: "Reemplazar un archivo", template_overwrite: "Reemplazar una plantilla", setup_business: "Cambiar la configuración del negocio", update_app: "Actualizar la app", style_overwrite: "Cambiar el estilo de todas las plantillas" };
const isVideo = (f: string) => /\.(mp4|mov)$/i.test(f);

/** The post a schedule card talks about, as it will look. */
function ScheduledPost({ id, when, account }: { id: string; when: string; account: Account }) {
  const [post, setPost] = useState<PostRow | null>(null);
  useEffect(() => { api.post(id).then(setPost).catch(() => {}); }, [id]);
  return post && <PostPreview account={account} kind={post.kind} caption={post.caption} hashtags={post.hashtags} media={post.media.map((m) => ({ url: mediaSrc(m), type: m.type }))} whenIso={when} />;
}

function ProposalCard({ p, account, onDone, onErr }: { p: AgentProposal; account: Account; onDone: () => void; onErr: (m: string) => void }) {
  const [when, setWhen] = useState("");
  const [busy, setBusy] = useState(false);
  const pl = p.payload;
  const act = async (f: () => Promise<unknown>) => { setBusy(true); onErr(""); try { await f(); } catch (e) { onErr((e as Error).message); } finally { setBusy(false); onDone(); } };
  const title = p.kind === "create_draft" ? `Borrador de ${pl.kind === "story" ? "historia" : pl.kind === "reel" ? "reel" : pl.kind === "carousel" ? "carrusel" : "post"}` : (TITLE[p.kind] ?? p.kind);
  return (
    <div className="card" style={{ borderColor: p.status === "pending" ? "var(--brand)" : undefined }}>
      <b>{title}</b>
      {p.kind === "create_draft" && (
        <>
          {p.status === "pending" ? <PostPreview account={account} kind={pl.kind} caption={pl.caption ?? ""} hashtags={pl.hashtags ?? []} whenIso={null} media={(pl.files as string[]).map((f) => ({ url: api.agent.fileUrl(f), type: isVideo(f) ? "video" : "image" }))} />
            : <div className="thumbs">{(pl.files as string[]).map((f) => (isVideo(f) ? <video key={f} src={api.agent.fileUrl(f)} /> : <img key={f} src={api.agent.fileUrl(f)} alt={f} />))}</div>}
          <div className="mute">Queda como borrador en el calendario. No se publica.</div>
        </>
      )}
      {p.kind === "schedule_post" && <><div className="mute"><a href={`#/post/${pl.postId}`}>Ver el post</a> · fecha propuesta: {dateTimeLabel(pl.when)}</div>{p.status === "pending" && <><label>Fecha y hora (podés cambiarla)</label><input type="datetime-local" value={when || toLocalInput(pl.when)} onChange={(e) => setWhen(e.target.value)} /></>}<div className="mute">Se publicará solo si la publicación real está prendida en Configuración.</div></>}
      {p.kind === "schedule_post" && p.status === "pending" && <ScheduledPost id={pl.postId} when={fromLocalInput(when) ?? pl.when} account={account} />}
      {p.kind === "unschedule_post" && <div className="mute"><a href={`#/post/${pl.postId}`}>Ver el post</a></div>}
      {p.kind === "fs_delete" && <div><code>{pl.path}</code> <span className="mute">· se guarda una copia, podés deshacerlo.</span></div>}
      {p.kind === "fs_move" && <div><code>{pl.from}</code> → <code>{pl.to}</code></div>}
      {p.kind === "fs_overwrite" && <div><code>{pl.path}</code> <span className="mute">· ya existía; se guarda una copia.</span><details><summary className="mute">Ver el contenido nuevo</summary><pre style={{ whiteSpace: "pre-wrap" }}>{pl.content}</pre></details></div>}
      {p.kind === "template_overwrite" && <div><code>plantillas/{pl.id}/</code> <span className="mute">· ya existía; se guarda una copia.</span></div>}
      {p.kind === "update_app" && <><ul>{(pl.changes as string[]).slice(0, 10).map((c, i) => <li key={i}>{c}</li>)}</ul><div className="mute">La app se cierra, se actualiza y vuelve a abrir sola (unos minutos). Antes guarda una copia de tus datos.</div></>}
      {p.kind === "style_overwrite" && <div><span className="mute">Se aplica a todas las plantillas; se guarda una copia del estilo actual.</span><details><summary className="mute">Ver el estilo nuevo</summary><pre style={{ whiteSpace: "pre-wrap" }}>{pl.files["plantillas/global.css"]}</pre></details></div>}
      {p.kind === "setup_business" && <details><summary className="mute">Ver lo que se va a escribir</summary><pre style={{ whiteSpace: "pre-wrap" }}>{Object.entries(pl.files as Record<string, string>).map(([f, t]) => `--- ${f}\n${t}`).join("\n")}</pre></details>}
      {p.status === "pending" ? (
        <div className="row" style={{ marginTop: 8 }}>
          <button className="primary" disabled={busy} onClick={() => act(() => api.agent.accept(p.id, p.kind === "schedule_post" ? { when: fromLocalInput(when) ?? pl.when } : {}))}>{p.kind === "schedule_post" ? "Programar" : p.kind === "create_draft" ? "Aceptar" : "Confirmar"}</button>
          <button disabled={busy} onClick={() => act(() => api.agent.reject(p.id))}>Rechazar</button>
        </div>
      ) : (
        <div className={p.status === "failed" ? "err" : "mute"} style={{ marginTop: 6 }}>{STATUS[p.status]}{p.status === "failed" && p.result?.error ? `: ${p.result.error}` : ""}{p.status === "accepted" && p.result?.postId ? <> · <a href={`#/post/${p.result.postId}`}>Abrir en el calendario</a></> : null}</div>
      )}
    </div>
  );
}

function FilesPanel({ files, onOpen, onClose }: { files: { path: string; entries: FileEntry[] }; onOpen: (p: string) => void; onClose: () => void }) {
  const up = files.path.includes("/") ? files.path.slice(0, files.path.lastIndexOf("/")) : "";
  const at = (name: string) => (files.path ? `${files.path}/${name}` : name);
  return (
    <div className="card">
      <div className="row"><b className="grow">Carpeta de trabajo{files.path ? ` / ${files.path}` : ""}</b>{files.path && <button onClick={() => onOpen(up)}>Subir</button>}<button onClick={onClose}>Cerrar</button></div>
      {files.entries.map((e) => <div key={e.name}>{e.type === "dir" ? <a href="#/pendientes" onClick={(ev) => { ev.preventDefault(); onOpen(at(e.name)); }}>📁 {e.name}</a> : <a href={api.agent.fileUrl(at(e.name))} target="_blank" rel="noreferrer">📄 {e.name}</a>}</div>)}
      {!files.entries.length && <div className="mute">Vacía.</div>}
      <div className="mute" style={{ marginTop: 6 }}><a href="#/ayuda/carpeta-de-trabajo">Qué hay en cada carpeta</a></div>
    </div>
  );
}
