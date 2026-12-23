import { test } from "node:test";
import assert from "node:assert/strict";
import { nextRun, type Every } from "../src/shared/plan";
const at = (s: string) => new Date(s).getTime();
const next = (every: Every, time: string, now: string, day = 1) =>
  nextRun({ every, at: time, day }, at(now));
test("a schedule finds its next local time", () => {
  // 23 December 2026 is a Wednesday.
  const now = "2026-12-23T10:15:30";
  assert.equal(next("day", "11:00", now), at("2026-12-23T11:00"));
  assert.equal(next("day", "09:00", now), at("2026-12-24T09:00"));
  assert.equal(next("hour", "09:05", now), at("2026-12-23T11:05"));
  assert.equal(next("hour", "09:40", now), at("2026-12-23T10:40"));
  assert.equal(next("week", "09:00", now), at("2026-12-28T09:00"));
  assert.equal(next("week", "11:00", now, 3), at("2026-12-23T11:00"));
  assert.equal(next("week", "10:00", now, 3), at("2026-12-30T10:00"));
  assert.equal(
    next("weekdays", "09:00", "2026-12-25T12:00:00"),
    at("2026-12-28T09:00"),
  );
  // Exactly on time means the next one, so a run never repeats itself.
  assert.equal(
    next("day", "09:00", "2026-12-23T09:00:00"),
    at("2026-12-24T09:00"),
  );
});
