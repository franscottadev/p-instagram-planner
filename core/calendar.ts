// Calendar math for the planner. Pure. Day boundaries follow the business time zone (core/settings.ts, IANA name with
// daylight saving). Day keys are "YYYY-MM-DD" in that zone. Weeks start on Monday. Day-key arithmetic never depends on a zone.
import { getTimezone } from "./settings.ts";
const pad = (n: number) => String(n).padStart(2, "0");

/** Offset of `tz` from UTC at the instant `ms`, in milliseconds (positive east of Greenwich). */
function offsetMs(ms: number, tz: string): number {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" }).formatToParts(new Date(ms));
  const g = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute"), g("second")) - Math.floor(ms / 1000) * 1000;
}

export type DayKey = string;
export const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export const WEEKDAYS = ["lun", "mar", "mié", "jue", "vie", "sáb", "dom"];

export function localFields(d: Date) {
  const t = new Date(d.getTime() + offsetMs(d.getTime(), getTimezone()));
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(), h: t.getUTCHours(), min: t.getUTCMinutes() };
}

export const dayKeyOf = (d: Date): DayKey => {
  const f = localFields(d);
  return `${f.y}-${pad(f.m)}-${pad(f.d)}`;
};
const parseKey = (k: DayKey) => {
  const [y, m, d] = k.split("-").map(Number);
  return { y, m, d };
};
const utcMs = (k: DayKey) => {
  const { y, m, d } = parseKey(k);
  return Date.UTC(y, m - 1, d);
};
const keyFromMs = (ms: number): DayKey => {
  const t = new Date(ms);
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
};

export const addDays = (k: DayKey, n: number): DayKey => keyFromMs(utcMs(k) + n * 86400e3);
/** First day of the month `n` months away from `k`'s month. */
export const addMonths = (k: DayKey, n: number): DayKey => {
  const { y, m } = parseKey(k);
  return keyFromMs(Date.UTC(y, m - 1 + n, 1));
};
export const mondayOf = (k: DayKey): DayKey => addDays(k, -((new Date(utcMs(k)).getUTCDay() + 6) % 7));
export const weekKeys = (anchor: DayKey): DayKey[] => Array.from({ length: 7 }, (_, i) => addDays(mondayOf(anchor), i));

export type MonthCell = { key: DayKey; day: number; inMonth: boolean };
/** Always 6 rows x 7 days, starting on the Monday on or before the 1st. */
export function monthMatrix(anchor: DayKey): MonthCell[][] {
  const { y, m } = parseKey(anchor);
  const first = keyFromMs(Date.UTC(y, m - 1, 1));
  const start = mondayOf(first);
  return Array.from({ length: 6 }, (_, r) =>
    Array.from({ length: 7 }, (_, c) => {
      const key = addDays(start, r * 7 + c);
      const p = parseKey(key);
      return { key, day: p.d, inMonth: p.y === y && p.m === m };
    }),
  );
}

export const monthTitle = (anchor: DayKey): string => {
  const { y, m } = parseKey(anchor);
  return `${MONTHS[m - 1]} ${y}`;
};
export const dayLabel = (k: DayKey): string => {
  const { d, m } = parseKey(k);
  return `${d} ${MONTHS[m - 1].slice(0, 3)}`;
};

/** The instant (ISO, UTC) at "HH:mm" business time on `key`. In a daylight-saving gap the time moves forward; in an overlap the first one wins. */
export function atLocal(key: DayKey, hhmm: string): string {
  const { y, m, d } = parseKey(key);
  const [h, mi] = hhmm.split(":").map(Number);
  const wall = Date.UTC(y, m - 1, d, h, mi);
  const tz = getTimezone();
  const first = wall - offsetMs(wall, tz);
  return new Date(wall - offsetMs(first, tz)).toISOString();
}

/** Same time of day, another day. Used when a chip is dropped on a different cell. */
export function moveToDay(iso: string, key: DayKey): string {
  const f = localFields(new Date(iso));
  return atLocal(key, `${pad(f.h)}:${pad(f.min)}`);
}

export const timeLabel = (iso: string): string => {
  const f = localFields(new Date(iso));
  return `${pad(f.h)}:${pad(f.min)}`;
};

const WEEKDAY_NAMES = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];
const weekdayIndex = (k: DayKey) => (new Date(utcMs(k)).getUTCDay() + 6) % 7; // Monday = 0
export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const monthName = (k: DayKey): string => MONTHS[parseKey(k).m - 1];
const dayAndMonth = (k: DayKey) => `${parseKey(k).d} de ${monthName(k)}`;

/** "Hoy", "Mañana", "Ayer" or "Jueves 3". */
export function dayName(k: DayKey, today: DayKey): string {
  if (k === today) return "Hoy";
  if (k === addDays(today, 1)) return "Mañana";
  if (k === addDays(today, -1)) return "Ayer";
  return `${capitalize(WEEKDAY_NAMES[weekdayIndex(k)])} ${parseKey(k).d}`;
}

/** "Mié 2 dic 2026, 13:00" */
export function dateTimeLabel(iso: string): string {
  const k = dayKeyOf(new Date(iso));
  return `${capitalize(WEEKDAYS[weekdayIndex(k)])} ${dayLabel(k)} ${parseKey(k).y}, ${timeLabel(iso)}`;
}

/** "Semana del 7 al 13 de diciembre", for the week that holds `k`. */
export function weekRangeLabel(k: DayKey): string {
  const from = mondayOf(k);
  const to = addDays(from, 6);
  const start = monthName(from) === monthName(to) ? String(parseKey(from).d) : dayAndMonth(from);
  return `Semana del ${start} al ${dayAndMonth(to)}`;
}

/** "13:00", "13:00 y 18:00", "09:00, 13:00 y 18:00". */
export const joinList = (items: string[]): string => (items.length > 1 ? `${items.slice(0, -1).join(", ")} y ${items[items.length - 1]}` : (items[0] ?? ""));

/** "Mié 9 y dom 13 de diciembre". The month is written after the last day of each month; past `max` days the rest is counted. */
export function daysSentence(keys: DayKey[], max = 4): string {
  if (!keys.length) return "";
  const shown = keys.slice(0, max);
  const parts = shown.map((k, i) => {
    const day = `${WEEKDAYS[weekdayIndex(k)]} ${parseKey(k).d}`;
    const next = shown[i + 1];
    return next && monthName(next) === monthName(k) ? day : `${day} de ${monthName(k)}`;
  });
  const rest = keys.length - shown.length;
  return capitalize(rest ? `${parts.join(", ")} y ${rest} más` : joinList(parts));
}

/** ISO -> value for <input type="datetime-local"> in business time. */
export const toLocalInput = (iso: string): string => `${dayKeyOf(new Date(iso))}T${timeLabel(iso)}`;
/** <input type="datetime-local"> value (read as business time) -> ISO. Null when empty or malformed. */
export function fromLocalInput(v: string): string | null {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v) ? atLocal(v.slice(0, 10), v.slice(11, 16)) : null;
}

/** The moment a post sits on the calendar: when it went out if published, otherwise when it is planned. */
export const effectiveAt = (p: { status: string; scheduled_at: string | null; published_at: string | null }): string | null =>
  p.status === "published" ? (p.published_at ?? p.scheduled_at) : p.scheduled_at;

/** Posts grouped by business day, earliest first. Posts without a date are left out (they live in the undated list). */
export function bucketByDay<T extends { at: string | null }>(posts: T[]): Map<DayKey, T[]> {
  const map = new Map<DayKey, T[]>();
  for (const p of posts) {
    if (!p.at) continue;
    const k = dayKeyOf(new Date(p.at));
    map.set(k, [...(map.get(k) ?? []), p]);
  }
  for (const list of map.values()) list.sort((a, b) => (a.at as string).localeCompare(b.at as string));
  return map;
}
