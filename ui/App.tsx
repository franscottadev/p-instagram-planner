import { useEffect, useState } from "react";
import { api, type State } from "./api.ts";
import { Agenda } from "./pages/Agenda.tsx";
import { Editor } from "./pages/Editor.tsx";
import { Templates } from "./pages/Templates.tsx";
import { Brand } from "./pages/Brand.tsx";
import { Pending } from "./pages/Pending.tsx";
import { Settings } from "./pages/Settings.tsx";
import { Help } from "./pages/Help.tsx";
import { Wizard } from "./pages/Wizard.tsx";

/** Tells the server this window is in use (it shuts itself down after a while without it). Only while the tab is visible. */
function useKeepAlive() {
  useEffect(() => {
    const ping = () => { if (document.visibilityState === "visible") api.ping().catch(() => {}); };
    ping();
    const t = setInterval(ping, 30_000);
    document.addEventListener("visibilitychange", ping);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", ping); };
  }, []);
}

const useHash = () => {
  const [h, setH] = useState(location.hash.slice(1) || "/");
  useEffect(() => { const f = () => setH(location.hash.slice(1) || "/"); addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); }, []);
  return h;
};

export function App() {
  const route = useHash();
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState("");
  const [closed, setClosed] = useState(false);
  const [asking, setAsking] = useState(false);
  useKeepAlive();
  const refresh = () => api.state().then(setState).catch((e) => setError(e.message));
  useEffect(() => { refresh(); const t = setInterval(refresh, 10_000); return () => clearInterval(t); }, []);

  if (closed) return <main><h1>Listo, el planificador se cerró</h1><p className="mute">Ya podés cerrar esta pestaña. Para volver a usarlo, abrilo de nuevo desde tus aplicaciones.</p></main>;
  if (error) return <main><div className="banner bad">No se pudo conectar con la app: {error}</div></main>;
  if (!state) return <main className="mute">Cargando…</main>;
  if (!state.configured && route !== "/ayuda" && !route.startsWith("/ayuda/")) return <main><Wizard state={state} onChange={refresh} onDone={() => { location.hash = "/"; refresh(); }} /></main>;

  if (route === "/asistente") return <main><Wizard state={state} onChange={refresh} onDone={() => { location.hash = "/"; refresh(); }} /></main>;

  const link = (to: string, label: string) => <a href={`#${to}`} className={(to === "/" ? route === "/" : route.startsWith(to)) ? "on" : ""}>{label}</a>;
  const [, page, arg] = route.split("/");
  return (
    <>
      <header className="top">
        <b>{state.business.name || "Instagram Planner"}</b>
        {link("/", "Calendario")}{link("/nuevo", "Nuevo post")}{link("/plantillas", "Plantillas")}{link("/pendientes", state.cards ? `Pendientes (${state.cards})` : "Pendientes")}{link("/config", "Configuración")}{link("/ayuda", "Ayuda")}
        {state.canQuit && <button className="quit" onClick={() => setAsking(true)}>Salir</button>}
      </header>
      <main>
        {state.update && <UpdateBanner changes={state.update.changes} />}
        <StatusBanner state={state} />
        {page === "nuevo" ? <Editor state={state} /> : page === "post" ? <Editor state={state} id={arg} /> : page === "pendientes" ? <Pending onChange={refresh} account={state.business} /> : page === "plantillas" ? <Templates id={arg} /> : page === "marca" ? <Brand account={state.business} /> : page === "config" ? <Settings state={state} onChange={refresh} /> : page === "ayuda" ? <Help slug={arg} /> : <Agenda />}
      </main>
      {state.app && <Footer app={state.app} onChecked={refresh} />}
      {asking && <QuitDialog pending={state.pending} canWake={state.wake.supported && state.publishEnabled} onCancel={() => setAsking(false)} onClosed={() => setClosed(true)} />}
    </>
  );
}

function UpdateBanner({ changes }: { changes: string[] }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const go = () => { setBusy(true); setErr(""); api.updateApp().catch((e) => { setErr((e as Error).message); setBusy(false); }); };
  return (
    <div className="banner warn">
      <div className="row"><span className="grow">{busy ? "Actualizando: la app se va a cerrar y volver a abrir en unos minutos…" : "Hay una versión nueva del planner."}</span><button className="primary" disabled={busy} onClick={go}>Actualizar</button></div>
      <details><summary>Qué cambia</summary><ul>{changes.slice(0, 10).map((c, i) => <li key={i}>{c}</li>)}</ul></details>
      {err && <div className="err">{err}</div>}
    </div>
  );
}

function Footer({ app, onChecked }: { app: NonNullable<State["app"]>; onChecked(): void }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const check = () => {
    setBusy(true); setMsg("");
    api.checkUpdate().then((r) => setMsg(r.upToDate ? "Estás al día." : "Hay una versión nueva: mirá el aviso de arriba."))
      .catch((e) => setMsg((e as Error).message))
      .finally(() => { setBusy(false); onChecked(); });
  };
  const checked = app.checkedAt ? new Date(app.checkedAt).toLocaleString("es", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "pendiente";
  return (
    <footer className="bottom mute">
      <span>Versión {app.hash} ({app.date.split("-").reverse().join("/")})</span>
      {app.canCheck && <><span>Último chequeo: {checked}</span><button disabled={busy} onClick={check}>{busy ? "Buscando…" : "Buscar actualizaciones"}</button></>}
      {msg && <span role="status">{msg}</span>}
    </footer>
  );
}

function StatusBanner({ state }: { state: State }) {
  const ig = state.services.find((s) => s.id === "instagram");
  if (!ig?.configured) return <div className="banner warn">Falta conectar Instagram para poder publicar. <a href="#/config">Ir a Configuración</a> · <a href="#/ayuda/composio">Cómo se hace</a></div>;
  if (!state.publishEnabled) return <div className="banner warn">La publicación real está <b>apagada</b>: los posts programados no se envían. Se prende en <a href="#/config">Configuración</a>.</div>;
  if (state.wake.supported) return <div className="banner ok">Publicación activa. Si cerrás la app, se abre sola en segundo plano a la hora de cada post. La computadora tiene que estar prendida.</div>;
  return <div className="banner ok">Publicación activa. Dejá esta app abierta y la computadora prendida a la hora programada.</div>;
}

/** Asks first, saying what happens to the posts that are still scheduled. */
function QuitDialog({ pending, canWake, onCancel, onClosed }: { pending: number; canWake: boolean; onCancel(): void; onClosed(): void }) {
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [noWake, setNoWake] = useState(false);
  const go = () => { setBusy(true); api.quit(noWake).then(onClosed).catch((e) => { setErr((e as Error).message); setBusy(false); }); };
  return (
    <div className="overlay" role="dialog" aria-modal="true">
      <div className="card dialog">
        <h2>¿Cerrar el planificador?</h2>
        {pending > 0
          ? <p>Tenés <b>{pending} post{pending === 1 ? "" : "s"} programado{pending === 1 ? "" : "s"}</b>. {canWake ? "Aunque cierres la app, se vuelve a abrir sola en segundo plano a la hora de cada uno (la computadora tiene que estar prendida)." : "Solo salen si la app está abierta a su hora; si la cerrás, quedan para cuando la vuelvas a abrir."}</p>
          : <p className="mute">No hay posts programados pendientes.</p>}
        {canWake && pending > 0 && <label className="row mute"><input type="checkbox" checked={noWake} onChange={(e) => setNoWake(e.target.checked)} /> No volver a abrirla sola: los posts programados no saldrán hasta que la abra yo.</label>}
        {err && <div className="banner bad">{err}</div>}
        <div className="row"><button onClick={onCancel} disabled={busy}>Cancelar</button><button className="primary" onClick={go} disabled={busy}>Salir</button></div>
      </div>
    </div>
  );
}
