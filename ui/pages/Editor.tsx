import { useEffect, useRef, useState } from "react";
import { api, type State } from "../api.ts";
import type { PostKind } from "../../core/caption.ts";
import { rawCaptionLength, MAX_CAPTION, MAX_HASHTAGS, checkMedia } from "../../core/caption.ts";
import { fromLocalInput, toLocalInput } from "../../core/calendar.ts";
import { carouselMismatch } from "../../core/image-fit.ts";
import { mediaSrc, type MediaItem } from "../../core/post-core.ts";
import type { PostRow } from "../../server/posts.ts";
import { PostPreview } from "../components/PostPreview.tsx";

const KINDS: [PostKind, string][] = [["image", "Imagen"], ["carousel", "Carrusel"], ["reel", "Reel"], ["story", "Historia"]];

export function Editor({ state, id }: { state: State; id?: string }) {
  const [post, setPost] = useState<PostRow | null>(null);
  const [kind, setKind] = useState<PostKind>("image");
  const [caption, setCaption] = useState("");
  const [tags, setTags] = useState("");
  const [media, setMedia] = useState<MediaItem[]>([]);
  const [planned, setPlanned] = useState("");
  const [notes, setNotes] = useState("");
  const [when, setWhen] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [warns, setWarns] = useState<string[]>([]); // rule problems in the caption: allowed in a draft, not when scheduling
  const file = useRef<HTMLInputElement>(null);
  const locked = post?.status === "published" || post?.status === "publishing";

  useEffect(() => {
    if (!id) return;
    api.post(id).then((p) => { setPost(p); setKind(p.kind); setCaption(p.caption); setTags(p.hashtags.join(", ")); setMedia(p.media); setPlanned(p.planned_date ?? ""); setNotes(p.notes); setWhen(p.scheduled_at ? toLocalInput(p.scheduled_at) : ""); }).catch((e) => setMsg({ ok: false, text: e.message }));
  }, [id]);

  const hashtags = tags.split(/[,\s]+/).filter(Boolean);
  const body = { kind, caption, hashtags, media, productSlugs: post?.product_slugs ?? [], plannedDate: planned || null, notes };
  const run = async (f: () => Promise<unknown>, ok: string, then?: () => void) => {
    setBusy(true); setMsg(null);
    try { await f(); setMsg({ ok: true, text: ok }); then?.(); } catch (e) { setMsg({ ok: false, text: (e as Error).message }); } finally { setBusy(false); }
  };
  const save = () => run(async () => {
    const r = id ? await api.update(id, body) : await api.create(body);
    setWarns(r.warnings ?? []);
    if (!id) location.hash = `/post/${(r as { id: string }).id}`;
  }, "Guardado como borrador.");
  const schedule = () => run(async () => {
    const iso = fromLocalInput(when);
    if (!iso) throw new Error("Elegí fecha y hora.");
    let pid = id;
    if (pid) await api.update(pid, body); else pid = (await api.create(body)).id;
    await api.schedule(pid, iso);
    location.hash = "/";
  }, "Programado.");
  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true); setMsg(null);
    try {
      const added: MediaItem[] = [];
      for (const f of Array.from(files)) { const r = await api.upload(f, kind === "story"); added.push({ path: r.path, type: r.type, ...(r.w && r.h ? { w: r.w, h: r.h } : {}) }); if (r.fit?.message) setMsg({ ok: true, text: r.fit.message }); }
      setMedia(kind === "carousel" ? [...media, ...added].slice(0, 10) : added.slice(0, 1));
    } catch (e) { setMsg({ ok: false, text: (e as Error).message }); } finally { setBusy(false); if (file.current) file.current.value = ""; }
  };

  const problem = checkMedia(kind, media);
  const ig = state.services.find((s) => s.id === "instagram");
  return (
    <>
      <h1>{id ? "Editar post" : "Nuevo post"} {post && <span className={`pill ${post.status}`}>{post.status}</span>}</h1>
      {post?.error && <div className="banner bad">{post.error}</div>}
      {post?.permalink && <p><a href={post.permalink} target="_blank" rel="noreferrer">Ver en Instagram</a></p>}
      <div className="card">
        <label>Tipo</label>
        <div className="tabs">{KINDS.map(([k, l]) => <button key={k} disabled={locked} className={kind === k ? "on" : ""} onClick={() => { setKind(k); setMedia([]); }}>{l}</button>)}</div>
        {kind === "story" ? <p className="mute">Las historias no llevan texto por la API: lo que se tenga que leer va dentro de la imagen o el video (9:16).</p> : (
          <>
            <label>Texto ({rawCaptionLength(caption, hashtags)}/{MAX_CAPTION})</label>
            <textarea disabled={locked} value={caption} onChange={(e) => { setCaption(e.target.value); setWarns([]); }} />
            {warns.length > 0 && <div className="banner warn"><b>Este texto rompe tus reglas</b> (se guarda como borrador, pero no se puede programar así):<ul>{warns.map((w) => <li key={w}>{w}</li>)}</ul></div>}
            <label>Hashtags (máximo {MAX_HASHTAGS}, separados por coma)</label>
            <input disabled={locked} value={tags} onChange={(e) => setTags(e.target.value)} />
          </>
        )}
        <label>{kind === "carousel" ? "Imágenes (2 a 10)" : kind === "reel" ? "Video" : kind === "story" ? "Imagen o video 9:16" : "Imagen"}</label>
        <input ref={file} type="file" disabled={locked || busy} multiple={kind === "carousel"} accept={kind === "reel" ? "video/mp4,video/quicktime" : kind === "story" ? "image/*,video/mp4,video/quicktime" : "image/*"} onChange={(e) => upload(e.target.files)} />
        <div className="thumbs">{media.map((m, i) => (m.type === "video" ? <video key={i} src={mediaSrc(m)} muted /> : <img key={i} src={mediaSrc(m)} />))}</div>
        {kind === "carousel" && carouselMismatch(media) && <p className="mute">{carouselMismatch(media)}</p>}
        {problem && media.length > 0 && <p className="mute">{problem}</p>}
        <label>Fecha potencial (solo ordena borradores)</label>
        <input type="date" disabled={locked} value={planned} onChange={(e) => setPlanned(e.target.value)} />
        <label>Nota interna</label>
        <input disabled={locked} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
      <PostPreview key={kind} account={state.business} kind={kind} caption={kind === "story" ? "" : caption} hashtags={kind === "story" ? [] : hashtags} media={media.map((m) => ({ url: mediaSrc(m), type: m.type }))} whenIso={fromLocalInput(when)} />
      {!locked && (
        <div className="card">
          <label>Programar para ({state.timezone}) · horarios sugeridos: {state.slots.join(", ")}</label>
          <div className="row">
            <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} style={{ width: 230 }} />
            <button className="primary" disabled={busy || !!problem || !when} onClick={schedule}>Programar</button>
            {post?.status === "scheduled" && <button disabled={busy} onClick={() => run(() => api.unschedule(id!), "Volvió a borrador.", () => location.reload())}>Pasar a borrador</button>}
          </div>
          {!ig?.configured && <p className="mute">Todavía no está conectado Instagram: podés programar, pero no va a salir hasta conectarlo.</p>}
        </div>
      )}
      <div className="row">
        {!locked && <button disabled={busy} onClick={save}>Guardar borrador</button>}
        {id && <button className="danger" disabled={busy || post?.status === "publishing"} onClick={() => { if (confirm(post?.status === "published" ? "Se oculta del planificador (en Instagram sigue publicado)." : "¿Eliminar este post?")) run(() => api.remove(id), "Eliminado.", () => (location.hash = "/")); }}>Eliminar</button>}
        <a className="btn" href="#/">Volver</a>
      </div>
      {msg && <p className={msg.ok ? "mute" : "err"}>{msg.text}</p>}
    </>
  );
}
