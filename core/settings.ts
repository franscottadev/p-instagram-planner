// Business-level settings the pure modules depend on: the time zone every day boundary is computed in, and the times of day
// when the publisher runs. One business per install, so this is process-wide. Loaded once from config/planner.config.json
// by the server; tests call configure() explicitly. The defaults are neutral (UTC, three daily slots).
export type Settings = { timezone: string; slots: string[] };

const DEFAULTS: Settings = { timezone: "UTC", slots: ["09:00", "13:00", "20:00"] };
let current: Settings = { ...DEFAULTS, slots: [...DEFAULTS.slots] };

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Is this an IANA time zone this runtime knows? */
export function isTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function configure(patch: Partial<Settings>): void {
  const next = { ...current, ...patch };
  if (!isTimezone(next.timezone)) throw new Error(`Zona horaria inválida: ${next.timezone}`);
  if (!next.slots.length || !next.slots.every((s) => HHMM.test(s))) throw new Error("Los horarios deben ser HH:mm (ej. 09:00).");
  current = { timezone: next.timezone, slots: [...new Set(next.slots)].sort() };
}

export const getTimezone = (): string => current.timezone;
export const getSlots = (): readonly string[] => current.slots;
