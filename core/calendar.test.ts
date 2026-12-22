import test from "node:test";
import assert from "node:assert/strict";
import { addDays, addMonths, atLocal, bucketByDay, dateTimeLabel, dayKeyOf, dayName, daysSentence, weekRangeLabel, effectiveAt, fromLocalInput, mondayOf, monthMatrix, moveToDay, timeLabel, toLocalInput, weekKeys } from "./calendar.ts";
import { configure } from "./settings.ts";
configure({ timezone: "America/Argentina/Buenos_Aires", slots: ["09:00", "13:00", "20:00"] });

test("Argentina day boundaries: 01:30Z is still the previous day", () => {
  assert.equal(dayKeyOf(new Date("2026-11-22T01:30:00Z")), "2026-11-21");
  assert.equal(dayKeyOf(new Date("2026-11-22T03:00:00Z")), "2026-11-22");
  assert.equal(timeLabel("2026-11-22T14:30:00Z"), "11:30");
});

test("atLocal / local input round trip", () => {
  assert.equal(atLocal("2026-11-22", "18:00"), "2026-11-22T21:00:00.000Z");
  assert.equal(atLocal("2026-11-22", "22:30"), "2026-11-23T01:30:00.000Z");
  assert.equal(toLocalInput("2026-11-23T01:30:00.000Z"), "2026-11-22T22:30");
  assert.equal(fromLocalInput("2026-11-22T22:30"), "2026-11-23T01:30:00.000Z");
  assert.equal(fromLocalInput(""), null);
});

test("moveToDay keeps the time of day", () => {
  assert.equal(moveToDay("2026-11-22T21:00:00.000Z", "2026-11-25"), "2026-11-25T21:00:00.000Z");
  // 22:30 local is already the next UTC day, still lands on the chosen local day
  assert.equal(dayKeyOf(new Date(moveToDay("2026-11-23T01:30:00.000Z", "2026-11-25"))), "2026-11-25");
});

test("weeks start on Monday; month and day arithmetic", () => {
  assert.equal(mondayOf("2026-11-22"), "2026-11-16"); // Sunday
  assert.deepEqual(weekKeys("2026-11-18"), ["2026-11-16", "2026-11-17", "2026-11-18", "2026-11-19", "2026-11-20", "2026-11-21", "2026-11-22"]);
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addMonths("2026-11-22", 2), "2027-01-01");
  assert.equal(addMonths("2026-01-15", -1), "2025-12-01");
});

test("monthMatrix is 6x7, starts on a Monday and flags the month", () => {
  const m = monthMatrix("2026-11-10");
  assert.equal(m.length, 6);
  assert.ok(m.every((r) => r.length === 7));
  assert.equal(m[0][0].key, "2026-10-26"); // Nov 1 2026 is a Sunday
  assert.equal(m[0][0].inMonth, false);
  assert.equal(m[0][6].key, "2026-11-01");
  assert.equal(m[0][6].inMonth, true);
  assert.equal(m.flat().filter((c) => c.inMonth).length, 30);
});

test("effectiveAt and bucketByDay", () => {
  assert.equal(effectiveAt({ status: "published", scheduled_at: "a", published_at: "b" }), "b");
  assert.equal(effectiveAt({ status: "scheduled", scheduled_at: "a", published_at: "b" }), "a");
  assert.equal(effectiveAt({ status: "draft", scheduled_at: null, published_at: null }), null);
  const map = bucketByDay([
    { id: 2, at: "2026-11-22T21:00:00.000Z" },
    { id: 1, at: "2026-11-22T15:00:00.000Z" },
    { id: 3, at: null },
    { id: 4, at: "2026-11-23T01:30:00.000Z" },
  ]);
  assert.deepEqual(map.get("2026-11-22")?.map((p) => p.id), [1, 2, 4]);
  assert.equal(map.size, 1);
});

test("24 h labels in Argentina time", () => {
  assert.equal(timeLabel("2026-12-02T16:00:00Z"), "13:00");
  assert.equal(timeLabel("2026-12-02T23:00:00Z"), "20:00");
  assert.equal(dateTimeLabel("2026-12-02T16:00:00Z"), "Mié 2 dic 2026, 13:00");
});

test("day names, week range and day sentences", () => {
  assert.equal(dayName("2026-12-02", "2026-12-02"), "Hoy");
  assert.equal(dayName("2026-12-03", "2026-12-02"), "Mañana");
  assert.equal(dayName("2026-12-10", "2026-12-02"), "Jueves 10");
  assert.equal(weekRangeLabel("2026-12-09"), "Semana del 7 al 13 de diciembre");
  assert.equal(daysSentence(["2026-12-09", "2026-12-13"]), "Mié 9 y dom 13 de diciembre");
  assert.equal(daysSentence(["2026-12-30", "2027-01-03"]), "Mié 30 de diciembre y dom 3 de enero");
  assert.equal(daysSentence(["2026-12-07", "2026-12-08", "2026-12-09"], 2), "Lun 7, mar 8 de diciembre y 1 más");
});

test("daylight saving: Madrid shifts between summer and winter", () => {
  configure({ timezone: "Europe/Madrid" });
  assert.equal(atLocal("2026-07-01", "12:00"), "2026-07-01T10:00:00.000Z"); // UTC+2
  assert.equal(atLocal("2026-12-01", "12:00"), "2026-12-01T11:00:00.000Z"); // UTC+1
  assert.equal(timeLabel("2026-07-01T10:00:00.000Z"), "12:00");
  assert.equal(dayKeyOf(new Date("2026-12-01T23:30:00Z")), "2026-12-02");
  configure({ timezone: "America/Argentina/Buenos_Aires" });
});

test("spring-forward gap moves the time forward", () => {
  configure({ timezone: "Europe/Madrid" });
  assert.equal(atLocal("2026-03-29", "02:30"), "2026-03-29T01:30:00.000Z");
  configure({ timezone: "America/Argentina/Buenos_Aires" });
});
