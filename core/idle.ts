// Idle shutdown rule. Pure: the server feeds it timestamps and whether work is in flight.

export type IdleInput = {
  /** ms epoch of the last sign of life (a UI ping or any API request). */
  lastActivity: number;
  now: number;
  /** 0 disables idle shutdown (the default for `npm start`). */
  idleMs: number;
  /** A scheduler pass is running or a post is mid-publish (Instagram container processing): never cut that off. */
  busy: boolean;
};

export type IdleDecision = "keep" | "shutdown";

export function idleDecision(i: IdleInput): IdleDecision {
  if (i.idleMs <= 0 || i.busy) return "keep";
  return i.now - i.lastActivity >= i.idleMs ? "shutdown" : "keep";
}

/** IDLE_MINUTES -> ms. Anything that is not a positive number means "never". */
export function idleMsFromEnv(value: string | undefined): number {
  const minutes = Number(value);
  return Number.isFinite(minutes) && minutes > 0 ? Math.round(minutes * 60_000) : 0;
}
