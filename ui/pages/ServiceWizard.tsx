import { useEffect, useState } from "react";
import { api } from "../api.ts";
import { checkValue, guideOf, type Mock, type Step } from "../../core/service-guides.ts";

// Illustrated "where do I find it" panel: a schematic window with the row to copy highlighted. Schematic on purpose:
// third-party menus change, a screenshot would go stale.
function MockWindow({ mock }: { mock: Mock }) {
  return (
    <div style={{ border: "1px solid var(--line)", borderRadius: 12, overflow: "hidden", background: "#fff", margin: "12px 0" }} aria-label={`Esquema: ${mock.window}`}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 12px", background: "#f1f0ee", borderBottom: "1px solid var(--line)" }}>
        {["#ef4444", "#f59e0b", "#22c55e"].map((c) => <span key={c} style={{ width: 10, height: 10, borderRadius: "50%", background: c }} />)}
        <span className="mute" style={{ marginLeft: 8 }}>{mock.window}</span>
      </div>
      <div style={{ padding: 14, display: "flex", flexDirection: "column", gap: 8 }}>
        {mock.rows.map((r) => (
          <div key={r.label} style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ flex: 1, padding: "9px 12px", borderRadius: 8, background: r.highlight ? "#eef2ff" : "#f7f7f6", border: r.highlight ? "2px solid var(--brand)" : "1px solid var(--line)", fontWeight: r.highlight ? 700 : 400, color: r.highlight ? "var(--ink)" : "var(--mute)" }}>{r.label}</div>
            {r.highlight && <span style={{ color: "var(--brand)", fontWeight: 700, fontSize: 13, whiteSpace: "nowrap" }}>◀ {mock.note}</span>}
          </div>
        ))}
      </div>
      <div className="mute" style={{ padding: "0 14px 10px", fontSize: 12 }}>Esquema ilustrativo: el sitio real puede verse distinto, buscá el mismo nombre.</div>
    </div>
  );
}

type Item = Step | { id: "test"; type: "test" };

export function ServiceWizard({ id, onClose, onChange }: { id: string; onClose: () => void; onChange: () => void }) {
  const guide = guideOf(id)!;
  const items: Item[] = [...guide.steps, { id: "test", type: "test" }];
  const [i, setI] = useState(0);
  const [saved, setSaved] = useState<Record<string, boolean>>({});
  const [value, setValue] = useState("");
  const [show, setShow] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [test, setTest] = useState<{ ok: boolean; text: string } | null>(null);
  const step = items[i];

  useEffect(() => { api.secrets().then(setSaved); }, []);
  useEffect(() => { setValue(""); setShow(false); setConfirmed(false); setErr(""); setTest(null); }, [i]);

  const next = () => setI((n) => Math.min(n + 1, items.length - 1));
  const saveField = async (key: string) => {
    if (!value.trim()) return next(); // empty = keep what is saved
    setBusy(true); setErr("");
    try { await api.saveSecrets({ [key]: value.trim() }); setSaved((s) => ({ ...s, [key]: true })); onChange(); next(); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const runTest = async () => {
    setBusy(true); setTest(null);
    try { const r = await api.test(id); setTest(r.ok ? { ok: true, text: "¡Conexión exitosa!" } : { ok: false, text: r.error ?? "No se pudo conectar." }); onChange(); }
    catch (e) { setTest({ ok: false, text: (e as Error).message }); } finally { setBusy(false); }
  };

  const check = step.type === "field" ? checkValue(step.check, value) : null;
  return (
    <div className="card" style={{ borderColor: "var(--brand)" }} role="dialog" aria-label={guide.name}>
      <div className="row"><b className="grow">{guide.name}</b><button onClick={onClose}>Cerrar</button></div>
      <p className="mute" style={{ margin: "6px 0 12px" }}>{guide.why}</p>
      <div className="row" style={{ gap: 6, marginBottom: 14 }} aria-label="Progreso">
        {items.map((s, n) => <span key={s.id} title={s.type === "test" ? "Probar" : s.title} style={{ flex: 1, height: 6, borderRadius: 4, background: n < i ? "var(--ok)" : n === i ? "var(--brand)" : "var(--line)" }} />)}
      </div>
      <div className="mute">Paso {i + 1} de {items.length}</div>

      {step.type === "info" && (
        <>
          <h2 style={{ marginTop: 4 }}>{step.title}</h2>
          <p>{step.body}</p>
          {step.mock && <MockWindow mock={step.mock} />}
          <div className="row">
            {step.link && <a className="btn" href={step.link.url} target="_blank" rel="noreferrer">{step.link.label} ↗</a>}
            {step.help && <a href={`#/ayuda/${step.help}`} target="_blank" rel="noreferrer">Ver la guía completa</a>}
          </div>
          <label style={{ display: "flex", gap: 8, alignItems: "center", color: "var(--ink)", marginTop: 14 }}><input type="checkbox" style={{ width: "auto" }} checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{step.confirm}</label>
          <div className="row" style={{ marginTop: 14 }}>{i > 0 && <button onClick={() => setI(i - 1)}>Atrás</button>}<span className="grow" /><button className="primary" disabled={!confirmed} onClick={next}>Siguiente</button></div>
        </>
      )}

      {step.type === "field" && (
        <>
          <h2 style={{ marginTop: 4 }}>{step.title}</h2>
          <p>{step.body}</p>
          <MockWindow mock={step.mock} />
          {step.link && <a className="btn" href={step.link.url} target="_blank" rel="noreferrer">{step.link.label} ↗</a>}
          <label style={{ color: "var(--ink)" }}>{step.label}</label>
          <div className="row" style={{ flexWrap: "nowrap" }}>
            <input autoFocus type={step.secret && !show ? "password" : "text"} autoComplete="off" spellCheck={false} value={value} placeholder={saved[step.key] ? "Ya guardado (dejá vacío para conservarlo)" : "Pegá acá"} onChange={(e) => setValue(e.target.value)} />
            {step.secret && <button onClick={() => setShow(!show)}>{show ? "Ocultar" : "Mostrar"}</button>}
          </div>
          <div className="mute" style={{ marginTop: 4 }}>{step.hint}</div>
          {check && check.level !== "empty" && <div style={{ marginTop: 6, color: check.level === "ok" ? "var(--ok)" : "var(--warn)", fontSize: 13 }}>{check.level === "ok" ? "✓ " : "⚠ "}{check.message}</div>}
          {err && <div className="err">{err}</div>}
          <div className="row" style={{ marginTop: 14 }}>{i > 0 && <button onClick={() => setI(i - 1)}>Atrás</button>}<span className="grow" /><button className="primary" disabled={busy || (!value.trim() && !saved[step.key])} onClick={() => saveField(step.key)}>{value.trim() ? "Guardar y seguir" : "Seguir"}</button></div>
        </>
      )}

      {step.type === "test" && (
        <>
          <h2 style={{ marginTop: 4 }}>Probemos la conexión</h2>
          <p>Hacemos una consulta de solo lectura para confirmar que los datos funcionan. No se publica nada.</p>
          <button className="primary" disabled={busy} onClick={runTest}>{busy ? "Probando…" : "Probar conexión"}</button>
          {test && (
            <div className={`banner ${test.ok ? "ok" : "bad"}`} style={{ marginTop: 12 }}>
              {test.ok ? "✓ " : "✗ "}{test.text}
              {!test.ok && <> · <a href={`#/ayuda/${guide.help}`} target="_blank" rel="noreferrer">Ver errores comunes</a>. Volvé atrás para corregir el dato.</>}
            </div>
          )}
          <div className="row" style={{ marginTop: 14 }}><button onClick={() => setI(i - 1)}>Atrás</button><span className="grow" /><button className={test?.ok ? "primary" : ""} onClick={onClose}>{test?.ok ? "Listo" : "Terminar sin probar"}</button></div>
        </>
      )}
    </div>
  );
}

/** List of services with a status dot and the button that opens the guided setup. Shared by Configuración and the first-run wizard. */
export function ServiceList({ services, onChange, compact }: { services: { id: string; name: string; configured: boolean }[]; onChange: () => void; compact?: boolean }) {
  const [open, setOpen] = useState<string | null>(null);
  if (open) return <ServiceWizard key={open} id={open} onClose={() => setOpen(null)} onChange={onChange} />;
  return (
    <>
      {services.map((s) => (
        <div key={s.id} className="card row">
          <span className={`dot ${s.configured ? "ok" : ""}`} />
          <div className="grow"><b>{s.name}</b><div className="mute">{s.configured ? "Conectado" : "Sin conectar"}</div></div>
          <button className={s.configured ? "" : "primary"} onClick={() => setOpen(s.id)}>{s.configured ? "Revisar" : compact ? "Conectar" : "Conectar paso a paso"}</button>
        </div>
      ))}
    </>
  );
}
