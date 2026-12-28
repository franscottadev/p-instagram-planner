import { useEffect, useState } from "react";
import type { State } from "../api.ts";
import { QUESTIONS, SECTIONS, validate, visible, withDefaults, asList, type Answers, type Question } from "../../core/wizard-spec.ts";
import { ServiceList } from "./ServiceWizard.tsx";

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`/api${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error((json as { error?: string }).error ?? `Error ${res.status}`), { errors: (json as { errors?: Record<string, string> }).errors });
  return json as T;
}

// Progress survives leaving the wizard (help pages, closing the app) until "Terminar y empezar" saves it for real.
export const DRAFT_KEY = "planner.wizard.draft";
function loadDraft(): { answers: Answers; step: number } | null {
  try { const d = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "null"); return d && typeof d.answers === "object" ? { answers: withDefaults(d.answers), step: Number(d.step) || 0 } : null; } catch { return null; }
}

export function Wizard({ state, onDone, onChange }: { state: State; onDone: () => void; onChange?: () => void }) {
  const [draft] = useState(loadDraft);
  const [answers, setAnswers] = useState<Answers>(draft?.answers ?? withDefaults({}));
  const [step, setStep] = useState(draft?.step ?? 0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const last = SECTIONS.length; // the step after the questions: services + finish

  useEffect(() => { if (!draft) fetch("/api/wizard").then((r) => r.json()).then((j: { answers: Answers | null }) => { if (j.answers) setAnswers(withDefaults(j.answers)); }); }, []);
  useEffect(() => { try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ answers, step })); } catch { /* storage unavailable: no draft */ } }, [answers, step]);

  const set = (id: string, v: Answers[string]) => setAnswers((a) => ({ ...a, [id]: v }));
  const section = SECTIONS[step];
  const qs = section ? QUESTIONS.filter((q) => q.section === section.id && visible(q, answers)) : [];

  const next = () => {
    const all = validate(answers);
    const mine = Object.fromEntries(qs.filter((q) => all[q.id]).map((q) => [q.id, all[q.id]]));
    setErrors(mine);
    if (!Object.keys(mine).length) { setStep(step + 1); window.scrollTo(0, 0); }
  };
  const finish = async () => {
    setBusy(true); setMsg("");
    try { await post("/wizard", { answers }); try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ } onDone(); }
    catch (e) {
      const errs = (e as { errors?: Record<string, string> }).errors;
      if (errs) { setErrors(errs); const bad = SECTIONS.findIndex((s) => QUESTIONS.some((q) => q.section === s.id && errs[q.id])); if (bad >= 0) setStep(bad); }
      setMsg((e as Error).message);
    } finally { setBusy(false); }
  };

  return (
    <div style={{ maxWidth: 640, margin: "0 auto" }}>
      <div className="row">
        <p className="mute grow">Paso {Math.min(step + 1, last + 1)} de {last + 1}</p>
        {state.configured && <button onClick={() => { try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ } location.hash = "/"; }}>Salir sin guardar</button>}
      </div>
      {step < last ? (
        <>
          <h1>{section.title}</h1>
          <p className="mute">{section.intro}</p>
          {qs.map((q) => <Ask key={q.id} q={q} value={answers[q.id]} error={errors[q.id]} onChange={(v) => set(q.id, v)} />)}
        </>
      ) : (
        <>
          <h1>Conectá tus servicios</h1>
          <p className="mute">Podés saltear este paso y hacerlo después en Configuración. Sin Instagram conectado, igual vas a poder armar y programar posts. Cada servicio tiene su guía.</p>
          <ServiceList services={state.services} compact onChange={() => onChange?.()} />
          <p className="mute">La publicación real queda <b>apagada</b> hasta que la prendas vos.</p>
        </>
      )}
      {msg && <p className="err">{msg}</p>}
      <div className="row" style={{ marginTop: 18 }}>
        {step > 0 && <button onClick={() => setStep(step - 1)}>Atrás</button>}
        <span className="grow" />
        {step < last ? <button className="primary" onClick={next}>Siguiente</button> : <button className="primary" disabled={busy} onClick={finish}>{busy ? "Guardando…" : "Terminar y empezar"}</button>}
      </div>
    </div>
  );
}

function Ask({ q, value, error, onChange }: { q: Question; value: Answers[string]; error?: string; onChange: (v: Answers[string]) => void }) {
  const str = typeof value === "string" ? value : "";
  const uploadLogo = async (f: File | undefined) => {
    if (!f) return;
    const form = new FormData(); form.set("file", f);
    const res = await fetch("/api/brand/logo", { method: "POST", body: form });
    const json = await res.json();
    if (res.ok) onChange(json.path); else alert(json.error);
  };
  return (
    <div>
      <label style={{ color: "var(--ink)", fontSize: 14 }}>{q.label}{q.required ? " *" : ""}</label>
      {q.help && <div className="mute" style={{ marginBottom: 4 }}>{q.help}</div>}
      {q.id === "logo" ? (
        <div className="row"><input type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" onChange={(e) => uploadLogo(e.target.files?.[0])} />{str && <span className="mute">Cargado</span>}</div>
      ) : q.type === "longtext" ? <textarea value={str} onChange={(e) => onChange(e.target.value)} />
      : q.type === "choice" ? <select value={str} onChange={(e) => onChange(e.target.value)}><option value="">Elegí…</option>{q.options!.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
      : q.type === "multi" ? <div className="row">{q.options!.map((o) => { const on = asList(value).includes(o.value); return <button key={o.value} className={on ? "primary" : ""} onClick={() => onChange(on ? asList(value).filter((x) => x !== o.value) : [...asList(value), o.value])}>{o.label}</button>; })}</div>
      : q.type === "bool" ? <div className="row">{[["no", "No"], ["si", "Sí"]].map(([v, l]) => <button key={v} className={(value === true || value === "si") === (v === "si") ? "primary" : ""} onClick={() => onChange(v === "si")}>{l}</button>)}</div>
      : q.type === "color" ? <input type="color" value={str || "#000000"} onChange={(e) => onChange(e.target.value)} style={{ width: 80, height: 38, padding: 2 }} />
      : q.type === "slots" ? <input value={asList(value).join(" ")} onChange={(e) => onChange(e.target.value.split(/[,\s]+/).filter(Boolean))} placeholder="09:00 13:00 20:00" />
      : <input type={q.type === "number" ? "number" : "text"} value={str} placeholder={q.placeholder} onChange={(e) => onChange(e.target.value)} />}
      {error && <div className="err">{error}</div>}
    </div>
  );
}
