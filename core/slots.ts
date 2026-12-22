// The times of day (business time zone) when the publisher runs. A scheduled post goes out in the first run at or after its time.
// Slots come from core/settings.ts (set in the wizard). Pure.
import { addDays, atLocal, dayKeyOf } from "./calendar.ts";
import { getSlots } from "./settings.ts";

/** First publisher run at or after `iso` (ISO UTC). */
export function nextSlotAtOrAfter(iso: string): string {
  const slots = getSlots();
  const day = dayKeyOf(new Date(iso));
  const from = new Date(iso).toISOString();
  for (const d of [day, addDays(day, 1)]) {
    for (const s of slots) {
      const at = atLocal(d, s);
      if (at >= from) return at;
    }
  }
  return atLocal(addDays(day, 1), slots[0]);
}

export const slotsLabel = (): string => {
  const s = [...getSlots()];
  return s.length > 1 ? `${s.slice(0, -1).join(", ")} y ${s[s.length - 1]}` : s[0];
};
