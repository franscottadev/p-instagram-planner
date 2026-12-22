import { useEffect, useMemo, useState } from "react";
import { api } from "../api.ts";
import { mediaSrc } from "../../core/post-core.ts";
import type { PostRow } from "../../server/posts.ts";
import { buildAgenda, describePost, needsAttention, tabCounts, KIND_LABEL, TABS, type Tab } from "../../core/agenda.ts";
import { addMonths, bucketByDay, dateTimeLabel, dayKeyOf, effectiveAt, monthMatrix, monthTitle, capitalize, WEEKDAYS, timeLabel } from "../../core/calendar.ts";

const TAB_LABEL: Record<Tab, string> = { proximos: "Próximos", publicados: "Publicados", borradores: "Borradores" };

export function Agenda() {
  const [posts, setPosts] = useState<PostRow[] | null>(null);
  const [tab, setTab] = useState<Tab>("proximos");
  const [view, setView] = useState<"calendario" | "lista">("calendario");
  const [offset, setOffset] = useState(0);
  const load = () => api.posts().then(setPosts);
  useEffect(() => { load(); }, []);
  const now = new Date();
  const today = dayKeyOf(now);
  const anchor = useMemo(() => addMonths(today, offset), [today, offset]);
  if (!posts) return <p className="mute">Cargando…</p>;

  const counts = tabCounts(posts);
  const byDay = bucketByDay(posts.map((p) => ({ p, at: effectiveAt(p) })));

  return (
    <>
      <div className="row" style={{ marginBottom: 12 }}>
        <h1 className="grow" style={{ margin: 0 }}>Calendario</h1>
        <div className="tabs" style={{ margin: 0 }}>
          <button className={view === "calendario" ? "on" : ""} onClick={() => setView("calendario")}>Mes</button>
          <button className={view === "lista" ? "on" : ""} onClick={() => setView("lista")}>Lista</button>
        </div>
        <a className="btn primary" href="#/nuevo">+ Nuevo post</a>
      </div>

      {view === "calendario" ? (
        <>
          <div className="row" style={{ marginBottom: 8 }}>
            <button onClick={() => setOffset(offset - 1)}>←</button>
            <b className="grow" style={{ textAlign: "center" }}>{capitalize(monthTitle(anchor))}</b>
            <button onClick={() => setOffset(0)}>Hoy</button>
            <button onClick={() => setOffset(offset + 1)}>→</button>
          </div>
          <div className="cal">
            {WEEKDAYS.map((w) => <div key={w} className="head">{w}</div>)}
            {monthMatrix(anchor).flat().map((cell) => (
              <div key={cell.key} className={`cell${cell.inMonth ? "" : " off"}${cell.key === today ? " today" : ""}`}>
                {cell.day}
                {(byDay.get(cell.key) ?? []).map(({ p }) => (
                  <a key={p.id} className={`chip ${p.status}`} href={`#/post/${p.id}`} title={describePost(p).title}>{p.scheduled_at || p.published_at ? timeLabel((p.published_at ?? p.scheduled_at) as string) : ""} {KIND_LABEL[p.kind]}</a>
                ))}
              </div>
            ))}
          </div>
          <Undated posts={posts} />
        </>
      ) : (
        <>
          <div className="tabs">{TABS.map((t) => <button key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>{TAB_LABEL[t]} ({counts[t]})</button>)}</div>
          <List posts={posts} tab={tab} now={now} />
        </>
      )}
    </>
  );
}

function Undated({ posts }: { posts: PostRow[] }) {
  const drafts = posts.filter((p) => p.status === "draft");
  if (!drafts.length) return null;
  return <><h2>Borradores sin fecha ({drafts.length})</h2>{drafts.map((p) => <PostCard key={p.id} p={p} now={new Date()} />)}</>;
}

function List({ posts, tab, now }: { posts: PostRow[]; tab: Tab; now: Date }) {
  const agenda = buildAgenda(posts, { estado: tab, tipo: "todos", rango: "dia" }, now);
  const rows = [...agenda.attention.map((p) => ({ p, late: true })), ...agenda.sections.flatMap((s) => s.days.flatMap((d) => d.rows.flatMap((r) => (r.type === "post" ? [{ p: r.post, late: false }] : r.posts.map((p) => ({ p, late: false }))))))];
  if (!rows.length) return <p className="mute">No hay nada acá todavía.</p>;
  return <>{rows.map(({ p, late }) => <PostCard key={p.id} p={p} now={now} late={late} />)}</>;
}

function PostCard({ p, now, late }: { p: PostRow; now: Date; late?: boolean }) {
  const d = describePost(p);
  const at = effectiveAt(p);
  return (
    <a className="card row" href={`#/post/${p.id}`} style={{ color: "inherit", textDecoration: "none" }}>
      {p.media[0]?.type === "image" && <img src={mediaSrc(p.media[0])} width={48} height={60} style={{ objectFit: "cover", borderRadius: 6 }} />}
      <div className="grow"><b>{d.title}</b><div className="mute">{KIND_LABEL[p.kind]} · {d.detail}</div>{(late || needsAttention(p, now)) && <div className="err">{p.error ?? "Pasó la hora y no salió."}</div>}</div>
      <div className="mute">{at ? dateTimeLabel(at) : p.planned_date ?? "Sin fecha"}</div>
      <span className={`pill ${p.status}`}>{p.status}</span>
    </a>
  );
}
