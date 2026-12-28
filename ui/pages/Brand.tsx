import { useEffect, useState } from "react";
import { api } from "../api.ts";
import { QUESTIONS } from "../../core/wizard-spec.ts";
import type { Brand as BrandData } from "../../core/brand.ts";
import type { StyleKey } from "../../core/template.ts";
import { PostPreview, type Account } from "../components/PostPreview.tsx";
import { DRAFT_KEY } from "./Wizard.tsx";

const COLORS = [["primary", "Color principal"], ["accent", "Color de acento"], ["background", "Fondo"], ["text", "Texto"]] as const;
const FONTS = QUESTIONS.find((q) => q.id === "font")!.options!;

/** Colours, font and logo on their own, without going through the whole setup again. */
export function Brand({ account }: { account: Account }) {
  const [brand, setBrand] = useState<BrandData | null>(null);
  const [overridden, setOverridden] = useState<StyleKey[]>([]);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [logoVersion, setLogoVersion] = useState(0);
  useEffect(() => { api.brand().then((r) => { setBrand(r.brand); setOverridden(r.overridden); }).catch((e) => setErr((e as Error).message)); }, []);

  // The sample is redrawn a moment after the last change; a late answer for an older choice is dropped.
  const [slides, setSlides] = useState<string[] | null>(null);
  const [drawing, setDrawing] = useState(false);
  useEffect(() => {
    if (!brand) return;
    let stale = false;
    setDrawing(true);
    const t = setTimeout(() => {
      api.previewBrand(brand).then((r) => { if (!stale) setSlides(r.slides); }).catch(() => { if (!stale) setSlides(null); }).finally(() => { if (!stale) setDrawing(false); });
    }, 400);
    return () => { stale = true; clearTimeout(t); };
  }, [brand, logoVersion]);

  if (!brand) return err ? <div className="banner bad">{err}</div> : <p className="mute">Cargando…</p>;
  const change = (next: BrandData) => { setBrand(next); setMsg(""); };
  const color = (k: keyof BrandData["colors"], v: string) => change({ ...brand, colors: { ...brand.colors, [k]: v } });
  const global = (k: StyleKey) => overridden.includes(k) && <span className="mute"> · lo está cambiando el <a href="#/plantillas">estilo global</a></span>;
  const upload = async (file: File | undefined) => {
    if (!file) return;
    setErr("");
    try { const { path } = await api.uploadLogo(file); change({ ...brand, logo: path }); setLogoVersion(Date.now()); }
    catch (e) { setErr((e as Error).message); }
  };
  const save = () => {
    setBusy(true); setErr(""); setMsg("");
    api.saveBrand(brand)
      .then(() => { try { localStorage.removeItem(DRAFT_KEY); } catch { /* an old setup draft would bring the old colours back */ } setMsg("Guardado. Vale para las imágenes que se generen desde ahora."); })
      .catch((e) => setErr((e as Error).message))
      .finally(() => setBusy(false));
  };

  return (
    <div>
      <p><a href="#/plantillas">← Volver a Plantillas</a></p>
      <h1>Tu marca</h1>
      <p className="mute">Colores, tipografía y logo que usan las plantillas.</p>
      <div className="brand-cols">
      <div className="card">
        {COLORS.map(([k, label]) => (
          <label key={k} className="row"><input type="color" value={brand.colors[k]} onChange={(e) => color(k, e.target.value)} style={{ width: 56, height: 34, padding: 2 }} /><span>{label} <span className="mute">{brand.colors[k]}</span>{global(k)}</span></label>
        ))}
        <label>Tipografía{global("font")}</label>
        <select value={brand.font} onChange={(e) => change({ ...brand, font: e.target.value })}>{FONTS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}</select>
        <label>Logo</label>
        <div className="row">
          <input type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" onChange={(e) => upload(e.target.files?.[0])} />
          {brand.logo && <button onClick={() => change({ ...brand, logo: null })}>Quitar logo</button>}
        </div>
        {err && <div className="banner bad">{err}</div>}
        <div className="row" style={{ marginTop: 12 }}><button className="primary" disabled={busy} onClick={save}>{busy ? "Guardando…" : "Guardar"}</button>{msg && <span role="status">{msg}</span>}</div>
      </div>
      <div>
        {slides?.length ? (
          <PostPreview account={account} kind={slides.length > 1 ? "carousel" : "image"} caption="Así se ve una publicación con tu marca." hashtags={[]} media={slides.map((url) => ({ url, type: "image" as const }))} whenIso={null} note={drawing ? "Actualizando la muestra…" : "Muestra con textos de ejemplo"} logo={brand.logo ? `${api.agent.fileUrl(brand.logo)}&v=${logoVersion}` : null} />
        ) : drawing ? <p className="mute">Dibujando la muestra…</p> : (
          // Without the desktop app nothing can be drawn: colours and font only.
          <div className="brand-sample" style={{ background: brand.colors.background, color: brand.colors.text, fontFamily: `"${brand.font}", sans-serif` }}>
            <link rel="stylesheet" href={`https://fonts.googleapis.com/css2?family=${brand.font.replace(/ /g, "+")}:wght@400;700&display=swap`} />
            <b style={{ color: brand.colors.primary }}>Así se ve un título</b>
            <span>Y así un texto de tus publicaciones.</span>
            <span className="brand-chip" style={{ background: brand.colors.accent, color: brand.colors.background }}>Destacado</span>
            {brand.logo && <img src={`${api.agent.fileUrl(brand.logo)}&v=${logoVersion}`} alt="Logo" />}
          </div>
        )}
      </div>
      </div>
    </div>
  );
}
