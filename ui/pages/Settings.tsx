import { useEffect, useState } from "react";
import { api, type State } from "../api.ts";
import { ServiceList } from "./ServiceWizard.tsx";
import { ConnectAgent } from "./ConnectAgent.tsx";

type Field = { key: string; label: string; secret: boolean };
const FIELDS: Record<string, Field[]> = {
  instagram: [{ key: "COMPOSIO_API_KEY", label: "Composio API key", secret: true }, { key: "COMPOSIO_USER_ID", label: "Composio user ID", secret: false }, { key: "INSTAGRAM_BUSINESS_ACCOUNT_ID", label: "ID de la cuenta de Instagram (Business)", secret: false }],
  media: [{ key: "CLOUDINARY_CLOUD_NAME", label: "Cloud name", secret: false }, { key: "CLOUDINARY_API_KEY", label: "API key", secret: false }, { key: "CLOUDINARY_API_SECRET", label: "API secret", secret: true }],
};

export function ServicesForm({ state, onChange }: { state: State; onChange: () => void }) {
  const [saved, setSaved] = useState<Record<string, boolean>>({});
  const [vals, setVals] = useState<Record<string, string>>({});
  const [result, setResult] = useState<Record<string, { ok: boolean; text: string }>>({});
  const [busy, setBusy] = useState("");
  const load = () => api.secrets().then(setSaved);
  useEffect(() => { load(); }, []);

  const save = async (id: string) => {
    setBusy(id);
    try {
      const mine = Object.fromEntries(FIELDS[id].map((f) => [f.key, vals[f.key] ?? ""]));
      await api.saveSecrets(mine);
      setVals((v) => ({ ...v, ...Object.fromEntries(FIELDS[id].map((f) => [f.key, ""])) }));
      await load(); onChange();
      setResult((r) => ({ ...r, [id]: { ok: true, text: "Guardado." } }));
    } catch (e) { setResult((r) => ({ ...r, [id]: { ok: false, text: (e as Error).message } })); } finally { setBusy(""); }
  };
  const test = async (id: string) => {
    setBusy(id);
    try { const r = await api.test(id); setResult((x) => ({ ...x, [id]: r.ok ? { ok: true, text: "Conexión OK." } : { ok: false, text: r.error ?? "Falló." } })); }
    catch (e) { setResult((x) => ({ ...x, [id]: { ok: false, text: (e as Error).message } })); } finally { setBusy(""); }
  };

  return (
    <>
      {state.services.filter((s) => FIELDS[s.id]).map((s) => (
        <div className="card" key={s.id}>
          <div className="row"><span className={`dot ${s.configured ? "ok" : ""}`} /><b className="grow">{s.name}</b><a href={`#/ayuda/${s.help}`}>¿Cómo lo configuro?</a></div>
          {FIELDS[s.id].map((f) => (
            <div key={f.key}>
              <label>{f.label}</label>
              <input type={f.secret ? "password" : "text"} autoComplete="off" placeholder={saved[f.key] ? "Guardado (dejá vacío para no cambiarlo)" : ""} value={vals[f.key] ?? ""} onChange={(e) => setVals({ ...vals, [f.key]: e.target.value })} />
            </div>
          ))}
          <div className="row" style={{ marginTop: 10 }}>
            <button disabled={!!busy} onClick={() => save(s.id)}>Guardar</button>
            <button disabled={!!busy || !s.configured} onClick={() => test(s.id)}>Probar conexión</button>
            {result[s.id] && <span className={result[s.id].ok ? "mute" : "err"}>{result[s.id].text}</span>}
          </div>
        </div>
      ))}
    </>
  );
}

export function Settings({ state, onChange }: { state: State; onChange: () => void }) {
  const [msg, setMsg] = useState("");
  const toggle = async () => {
    if (!state.publishEnabled && !confirm("Con esto, los posts programados se publican de verdad en Instagram. ¿Prender la publicación?")) return;
    await api.saveSecrets({ PUBLISH_ENABLED: state.publishEnabled ? "false" : "true" });
    setMsg(""); onChange();
  };
  return (
    <>
      <h1>Configuración</h1>
      <div className="card row">
        <div className="grow"><b>Publicación real en Instagram</b><div className="mute">{state.publishEnabled ? "Prendida: los posts programados salen a su hora, con la app abierta." : "Apagada: los posts quedan programados pero no salen."}</div></div>
        <button className={state.publishEnabled ? "danger" : "primary"} onClick={toggle}>{state.publishEnabled ? "Apagar" : "Prender"}</button>
      </div>
      <h2>Servicios</h2>
      <p><a href="#/marca">Tu marca: colores, tipografía y logo</a></p>
      <p className="mute">Conectá cada servicio con el asistente: te muestra dónde está cada dato y prueba la conexión al final.</p>
      <ServiceList services={state.services} onChange={onChange} />
      <details style={{ marginBottom: 12 }}><summary className="mute" style={{ cursor: "pointer" }}>Modo avanzado: pegar los datos directamente</summary><div style={{ marginTop: 10 }}><ServicesForm state={state} onChange={onChange} /></div></details>
      <ConnectAgent />
      <h2>Tu negocio</h2>
      <div className="card row"><div className="grow mute">Volvé a contestar el asistente para cambiar marca, voz, reglas o ritmo. Tus respuestas actuales aparecen cargadas.</div><a className="btn" href="#/asistente">Abrir el asistente</a></div>
      {msg && <p className="mute">{msg}</p>}
    </>
  );
}
