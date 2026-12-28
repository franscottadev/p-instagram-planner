import { useEffect, useState } from "react";
import { api } from "../api.ts";
import { composeCaption, feedPreview, type PostKind } from "../../core/caption.ts";
import { MAX_RATIO, MIN_RATIO } from "../../core/image-fit.ts";
import { dateTimeLabel } from "../../core/calendar.ts";

export type PreviewMedia = { url: string; type: "image" | "video" };
export type Account = { name: string; handle: string };

/** The person's logo, if they uploaded one. */
function useLogo(): string | null {
  const [logo, setLogo] = useState<string | null>(null);
  useEffect(() => {
    fetch(api.agent.fileUrl("config/brand.json")).then((r) => (r.ok ? r.json() : null)).then((b) => setLogo(b?.logo ? api.agent.fileUrl(b.logo) : null)).catch(() => {});
  }, []);
  return logo;
}

/** A guide of how the post will look in Instagram, not a pixel-perfect copy. */
export function PostPreview({ account, kind, caption, hashtags, media, whenIso, logo: draftLogo, note }: { account: Account; kind: PostKind; caption: string; hashtags: string[]; media: PreviewMedia[]; whenIso: string | null; /** A logo not saved yet (null = none). */ logo?: string | null; /** Replaces the date line. */ note?: string }) {
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const [ratio, setRatio] = useState(4 / 5);
  const savedLogo = useLogo();
  const logo = draftLogo === undefined ? savedLogo : draftLogo;
  const i = Math.min(index, Math.max(0, media.length - 1));
  const current = media[i];
  const text = composeCaption(caption, hashtags);
  const { shown, truncated } = feedPreview(text);
  const name = account.handle || account.name || "tu_cuenta";
  const tall = kind === "story" || kind === "reel";
  const avatar = logo ? <img className="ig-avatar" src={logo} alt="" /> : <span className="ig-avatar">{name.slice(0, 1).toUpperCase()}</span>;
  // The feed crops every slide of a carousel to the first one's ratio.
  const measure = (w: number, h: number) => { if (i === 0 && w && h) setRatio(Math.min(MAX_RATIO, Math.max(MIN_RATIO, w / h))); };

  return (
    <figure className={tall ? "ig tall" : "ig"} aria-label="Vista previa en Instagram">
      <div className="ig-head">{avatar}<b>{name}</b></div>
      <div className="ig-media" style={{ aspectRatio: String(tall ? 9 / 16 : ratio) }}>
        {!current ? <span className="mute">Todavía no hay {kind === "reel" ? "video" : "imagen"}.</span>
          : current.type === "video" ? <video key={current.url} src={current.url} controls muted />
          : <img key={current.url} src={current.url} alt={`Archivo ${i + 1}`} style={{ objectFit: tall ? "contain" : "cover" }} onLoad={(e) => measure(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight)} />}
        {kind === "carousel" && media.length > 1 && (
          <>
            <span className="ig-count">{i + 1}/{media.length}</span>
            <button type="button" className="ig-nav left" aria-label="Anterior" disabled={i === 0} onClick={() => setIndex(i - 1)}>‹</button>
            <button type="button" className="ig-nav right" aria-label="Siguiente" disabled={i === media.length - 1} onClick={() => setIndex(i + 1)}>›</button>
          </>
        )}
      </div>
      {kind === "carousel" && media.length > 1 && <div className="ig-dots" aria-hidden>{media.map((m, k) => <span key={m.url + k} className={k === i ? "on" : ""} />)}</div>}
      <figcaption>
        {kind === "story" ? <span className="mute">Historia: dura 24 horas y no lleva texto aparte.</span> : text ? (
          <span className="ig-text"><b>{name}</b> {open || !truncated ? text : shown}{truncated && !open && <>… <button type="button" className="ig-more" onClick={() => setOpen(true)}>más</button></>}</span>
        ) : <span className="mute">Todavía no hay texto.</span>}
        <span className="mute">{note ?? (whenIso ? `Sale: ${dateTimeLabel(whenIso)}` : "Sin fecha programada")}</span>
      </figcaption>
    </figure>
  );
}
