import test from "node:test";
import assert from "node:assert/strict";
import { nextSlotAtOrAfter, slotsLabel } from "./slots.ts";
import { configure, getSlots } from "./settings.ts";
configure({ timezone: "America/Argentina/Buenos_Aires", slots: ["09:00", "13:00", "20:00"] });

test("posts go out in the first run at or after their time", () => {
  assert.equal(nextSlotAtOrAfter("2026-11-22T15:30:00.000Z"), "2026-11-22T16:00:00.000Z"); // 12:30 -> 13:00
  assert.equal(nextSlotAtOrAfter("2026-11-22T16:00:00.000Z"), "2026-11-22T16:00:00.000Z"); // exactly on a slot
  assert.equal(nextSlotAtOrAfter("2026-11-23T00:30:00.000Z"), "2026-11-23T12:00:00.000Z"); // 21:30 -> next day 09:00
  assert.equal(nextSlotAtOrAfter("2026-11-22T10:00:00.000Z"), "2026-11-22T12:00:00.000Z"); // 07:00 -> 09:00
});

test("label and settings validation", () => {
  assert.equal(slotsLabel(), "09:00, 13:00 y 20:00");
  assert.throws(() => configure({ slots: ["9am"] }), /HH:mm/);
  assert.throws(() => configure({ timezone: "Mars/Base" }), /Zona horaria/);
  assert.deepEqual([...getSlots()], ["09:00", "13:00", "20:00"]);
});
