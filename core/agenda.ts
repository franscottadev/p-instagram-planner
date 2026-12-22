// What /admin/marketing shows: URL params, tabs, the list grouped by day, week or month, the days without a feed post and
// the summary cards. Pure, in Argentina time (see calendar.ts): runs under node --test.
import type { PostKind } from "./caption.ts";
import { addDays, atLocal, capitalize, dayKeyOf, effectiveAt, mondayOf, monthTitle, weekRangeLabel, type DayKey } from "./calendar.ts";
import type { MediaItem } from "./post-core.ts";
import { getSlots } from "./settings.ts";

export type AgendaPost = {
  id: string; kind: PostKind; status: string; caption: string; hashtags?: string[] | null; media: MediaItem[] | null;
  scheduled_at: string | null; published_at: string | null; updated_at: string; ig_media_id: string | null;
  error?: string | null; planned_date?: string | null; product_slugs?: string[] | null;
};

export const VIEWS = ["calendario", "lista"] as const;
export const TABS = ["proximos", "publicados", "borradores"] as const;
export const TYPES = ["todos", "reels", "carruseles", "imagenes", "historias"] as const;
export const RANGES = ["dia", "semana", "mes"] as const;
export type Tab = (typeof TABS)[number];
export type TypeFilter = (typeof TYPES)[number];
export type Range = (typeof RANGES)[number];
export type Query = { vista: (typeof VIEWS)[number]; estado: Tab; tipo: TypeFilter; rango: Range };

const DEFAULTS: Query = { vista: "calendario", estado: "proximos", tipo: "todos", rango: "dia" };
const oneOf = <T extends string>(options: readonly T[], v: unknown, fallback: T): T => (options.includes(v as T) ? (v as T) : fallback);

export const parseQuery = (sp: Record<string, string | string[] | undefined>): Query => ({
  vista: oneOf(VIEWS, sp.vista, DEFAULTS.vista),
  estado: oneOf(TABS, sp.estado, DEFAULTS.estado),
  tipo: oneOf(TYPES, sp.tipo, DEFAULTS.tipo),
  rango: oneOf(RANGES, sp.rango, DEFAULTS.rango),
});

/** The address of a view. The untouched calendar keeps the short one; anything else spells every param, so it can be shared. */
export function viewHref(q: Query, patch: Partial<Query> = {}): string {
  const n = { ...q, ...patch };
  if (n.vista === "calendario" && n.estado === DEFAULTS.estado && n.tipo === DEFAULTS.tipo && n.rango === DEFAULTS.rango) return "/";
  return `/?${new URLSearchParams(n).toString()}`;
}

export const KIND_LABEL: Record<PostKind, string> = { image: "Imagen", carousel: "Carrusel", reel: "Reel", story: "Historia" };
const TYPE_KIND: Record<Exclude<TypeFilter, "todos">, PostKind> = { reels: "reel", carruseles: "carousel", imagenes: "image", historias: "story" };

/** Ids that tie each list tab to the panel under it. */
/** `cancelled` is a status the database allows and no code writes: it sits with the drafts rather than disappearing. */
export const tabOf = (status: string): Tab => (status === "published" ? "publicados" : status === "draft" || status === "cancelled" ? "borradores" : "proximos");

export function tabCounts(posts: AgendaPost[]): Record<Tab, number> {
  const out: Record<Tab, number> = { proximos: 0, publicados: 0, borradores: 0 };
  for (const p of posts) out[tabOf(p.status)]++;
  return out;
}

/** The scheduler ticks every minute, so a post still waiting this long after its time needs a look (app closed, publishing off, error). */
export const LATE_AFTER_MS = 30 * 60_000;

/** Failed, or still scheduled well after the clock run that should have published it. */
export function needsAttention(p: AgendaPost, now: Date): boolean {
  if (p.status === "failed") return true;
  if (p.status !== "scheduled" || !p.scheduled_at) return false;
  return now.getTime() > new Date(p.scheduled_at).getTime() + LATE_AFTER_MS;
}

/** The moment shown for a post in the list. Drafts have none. */
export const timeOf = (p: AgendaPost): string | null => (tabOf(p.status) === "borradores" ? null : effectiveAt(p));
/** What a post is sorted and grouped by: its time, or for a draft its last edit. */
const sortAt = (p: AgendaPost): string => timeOf(p) ?? p.updated_at;
const instant = (iso: string) => new Date(iso).getTime();

export const FEED_WINDOW_DAYS = 14;
const COVERS = ["scheduled", "publishing", "published"];

/** Days in the next two weeks with no reel, carousel or image. Today stops counting after the last clock run. */
export function freeDays(posts: AgendaPost[], now: Date): DayKey[] {
  const today = dayKeyOf(now);
  const taken = new Set<DayKey>();
  for (const p of posts) {
    const at = effectiveAt(p);
    if (p.kind !== "story" && COVERS.includes(p.status) && at) taken.add(dayKeyOf(new Date(at)));
  }
  const closed = now.getTime() >= instant(atLocal(today, getSlots()[getSlots().length - 1]));
  return Array.from({ length: FEED_WINDOW_DAYS }, (_, i) => addDays(today, i)).filter((k) => !taken.has(k) && !(closed && k === today));
}

export function summarize<T extends AgendaPost>(posts: T[], now: Date): { next: T | null; feed: number; stories: number; free: DayKey[] } {
  const today = dayKeyOf(now);
  const last = addDays(today, FEED_WINDOW_DAYS - 1);
  const waiting = posts
    .filter((p) => (p.status === "scheduled" || p.status === "publishing") && p.scheduled_at && !needsAttention(p, now))
    .sort((a, b) => instant(a.scheduled_at as string) - instant(b.scheduled_at as string));
  const inWindow = waiting.filter((p) => {
    const k = dayKeyOf(new Date(p.scheduled_at as string));
    return k >= today && k <= last;
  });
  const stories = inWindow.filter((p) => p.kind === "story").length;
  return { next: waiting[0] ?? null, feed: inWindow.length - stories, stories, free: freeDays(posts, now) };
}

export type AgendaRow<T> = { type: "post"; post: T } | { type: "stories"; posts: T[] };
export type AgendaDay<T> = { key: DayKey; rows: AgendaRow<T>[]; free: boolean };
export type AgendaSection<T> = { id: string; title: string | null; days: AgendaDay<T>[] };
export type Agenda<T> = { attention: T[]; sections: AgendaSection<T>[] };

/** In week and month views, two or more stories of a day share one row, placed where the first one was. */
function rowsOf<T extends AgendaPost>(posts: T[], group: boolean): AgendaRow<T>[] {
  const stories = posts.filter((p) => p.kind === "story");
  if (!group || stories.length < 2) return posts.map((post) => ({ type: "post", post }));
  return posts.flatMap((post): AgendaRow<T>[] => (post.kind !== "story" ? [{ type: "post", post }] : post === stories[0] ? [{ type: "stories", posts: stories }] : []));
}

const sectionOf = (key: DayKey, range: Range): { id: string; title: string | null } =>
  range === "semana" ? { id: mondayOf(key), title: weekRangeLabel(key) } : range === "mes" ? { id: key.slice(0, 7), title: capitalize(monthTitle(key)) } : { id: "dias", title: null };

/** The list of one tab. Upcoming runs forward from today; published and drafts run backwards from the newest. */
export function buildAgenda<T extends AgendaPost>(posts: T[], q: Pick<Query, "estado" | "tipo" | "rango">, now: Date): Agenda<T> {
  const upcoming = q.estado === "proximos";
  const direction = upcoming ? 1 : -1;
  const mine = posts
    .filter((p) => tabOf(p.status) === q.estado && (q.tipo === "todos" || p.kind === TYPE_KIND[q.tipo]))
    .sort((a, b) => direction * (instant(sortAt(a)) - instant(sortAt(b))));
  const late = upcoming ? mine.filter((p) => needsAttention(p, now)) : [];
  const days = new Map<DayKey, T[]>();
  for (const p of mine) {
    if (late.includes(p)) continue;
    const k = dayKeyOf(new Date(sortAt(p)));
    days.set(k, [...(days.get(k) ?? []), p]);
  }
  // Free days only make sense against the whole feed, so a type filter hides them.
  const free = new Set(upcoming && q.tipo === "todos" ? freeDays(posts, now) : []);
  const keys = [...new Set([...days.keys(), ...free])].sort((a, b) => direction * a.localeCompare(b));
  const sections: AgendaSection<T>[] = [];
  for (const key of keys) {
    const head = sectionOf(key, q.rango);
    let section = sections[sections.length - 1];
    if (section?.id !== head.id) sections.push((section = { ...head, days: [] }));
    section.days.push({ key, rows: rowsOf(days.get(key) ?? [], q.rango !== "dia"), free: free.has(key) });
  }
  return { attention: late, sections };
}

const flat = (s: string) => s.replace(/\s+/g, " ").trim();

/** First sentence of the first line, and everything after it. */
export function splitCaption(caption: string): { head: string; rest: string } {
  const text = caption.trim();
  const line = text.split("\n")[0];
  const end = line.search(/[.!?…](\s|$)/);
  const head = end < 0 ? line : line.slice(0, end + 1);
  return { head: head.trim(), rest: flat(text.slice(head.length)) };
}

const mediaLabel = (media: MediaItem[]): string =>
  !media.length ? "Sin archivo" : media.length > 1 ? `${media.length} archivos` : media[0].type === "video" ? "1 video" : "1 imagen";

/** The two lines of a row: the product when the post names one, else the first sentence; then a detail. */
export function describePost(p: AgendaPost, names: Record<string, string> = {}): { title: string; detail: string } {
  const media = p.media ?? [];
  if (p.kind === "story") return { title: KIND_LABEL.story, detail: `Sin texto · ${!media.length ? "sin archivo" : media[0].type === "video" ? "video" : "imagen"}` };
  const products = (p.product_slugs ?? []).map((s) => names[s]).filter(Boolean);
  const tags = (p.hashtags ?? []).map((t) => `#${t}`).join(" ");
  if (products.length) {
    return { title: products.length > 1 ? `${products[0]} +${products.length - 1}` : products[0], detail: flat(p.caption) || tags || mediaLabel(media) };
  }
  const { head, rest } = splitCaption(p.caption);
  if (!head) return { title: `${KIND_LABEL[p.kind]} sin texto`, detail: tags || mediaLabel(media) };
  return { title: head, detail: rest || tags || mediaLabel(media) };
}

/** Instagram drops a story's link when it expires, a day after it went out. */
export function hasInstagramLink(p: AgendaPost, now: Date): boolean {
  if (p.status !== "published" || !p.ig_media_id) return false;
  return p.kind !== "story" || (!!p.published_at && now.getTime() - instant(p.published_at) < 24 * 3600_000);
}
