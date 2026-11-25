import { describe, expect, it } from "vitest";

import {
  buildPeriodSummary,
  createBackupText,
  createEmptyTracker,
  getIncompleteDates,
  getMissedCounts,
  getOldestIncompleteDate,
  getPendingMissed,
  parseTrackerBackup,
  recordMakeup,
  updatePrayer,
} from "@/lib/prayer-tracker";

describe("prayer tracker rules", () => {
  it("never flags today, even when today's saved record is incomplete", () => {
    const state = updatePrayer(createEmptyTracker(), "2026-11-23", "fajr", "missed");

    expect(getIncompleteDates(state, "2026-11-23")).toEqual([]);
    expect(getOldestIncompleteDate(createEmptyTracker(), "2026-11-23")).toBeNull();
  });

  it("flags yesterday when any prayer is unmarked", () => {
    const state = updatePrayer(createEmptyTracker(), "2026-11-22", "fajr", "with_jamat");

    expect(getIncompleteDates(state, "2026-11-23")).toEqual(["2026-11-22"]);
  });

  it("flags a previous day with a missed prayer and pending makeup", () => {
    let state = createEmptyTracker();
    state = updatePrayer(state, "2026-11-22", "fajr", "missed");
    state = updatePrayer(state, "2026-11-22", "zuhr", "with_jamat");
    state = updatePrayer(state, "2026-11-22", "asr", "with_jamat");
    state = updatePrayer(state, "2026-11-22", "maghrib", "with_jamat");
    state = updatePrayer(state, "2026-11-22", "isha", "with_jamat");

    expect(getPendingMissed(state).fajr).toBe(1);
    expect(getIncompleteDates(state, "2026-11-23")).toEqual(["2026-11-22"]);
  });

  it("clears a previous day's attention flag after its missed prayer is made up", () => {
    let state = createEmptyTracker();
    state = updatePrayer(state, "2026-11-22", "fajr", "missed");
    state = updatePrayer(state, "2026-11-22", "zuhr", "with_jamat");
    state = updatePrayer(state, "2026-11-22", "asr", "with_jamat");
    state = updatePrayer(state, "2026-11-22", "maghrib", "with_jamat");
    state = updatePrayer(state, "2026-11-22", "isha", "with_jamat");

    expect(getIncompleteDates(recordMakeup(state, "fajr"), "2026-11-23")).toEqual([]);
  });

  it("keeps an unmarked prayer separate from Missed and flags incomplete days", () => {
    const state = updatePrayer(createEmptyTracker(), "2026-11-20", "fajr", "missed");

    expect(getMissedCounts(state).fajr).toBe(1);
    expect(getPendingMissed(state).fajr).toBe(1);
    expect(getIncompleteDates(state, "2026-11-21")).toEqual(["2026-11-20"]);
  });

  it("limits makeup to pending missed prayers and never makes pending negative", () => {
    const missed = updatePrayer(createEmptyTracker(), "2026-11-20", "fajr", "missed");
    const paid = recordMakeup(missed, "fajr");
    const extra = recordMakeup(paid, "fajr");

    expect(paid.makeup.fajr).toBe(1);
    expect(getPendingMissed(paid).fajr).toBe(0);
    expect(extra.makeup.fajr).toBe(1);
    expect(getPendingMissed(extra).fajr).toBe(0);
  });

  it("removes an edited Missed mark while leaving makeup as a separate running count", () => {
    const missed = updatePrayer(createEmptyTracker(), "2026-11-20", "zuhr", "missed");
    const paid = recordMakeup(missed, "zuhr");
    const corrected = updatePrayer(paid, "2026-11-20", "zuhr", "with_jamat");

    expect(getMissedCounts(corrected).zuhr).toBe(0);
    expect(corrected.makeup.zuhr).toBe(1);
    expect(getPendingMissed(corrected).zuhr).toBe(0);
  });

  it("excludes future dates from the current month's denominator and percentages", () => {
    let state = createEmptyTracker();
    state = updatePrayer(state, "2026-11-21", "fajr", "with_jamat");
    state = updatePrayer(state, "2026-11-22", "fajr", "with_jamat");
    const summary = buildPeriodSummary(state, "month", "2026-11-21", "2026-11-21");

    expect(summary.dayCount).toBe(21);
    expect(summary.denominator).toBe(101);
    expect(summary.jamatPercent).toBeCloseTo((1 / 101) * 100);
    expect(summary.rows[0]?.counts.with_jamat).toBe(1);
  });

  it("uses only today's saved marks alongside full past days in prayer denominators", () => {
    let state = createEmptyTracker();
    state = updatePrayer(state, "2026-11-21", "fajr", "with_jamat");
    state = updatePrayer(state, "2026-11-21", "zuhr", "missed");
    const summary = buildPeriodSummary(state, "month", "2026-11-21", "2026-11-21");

    expect(summary.denominator).toBe(102);
    expect(summary.prayerPercent).toBeCloseTo((1 / 102) * 100);
    expect(summary.rows[0]?.percent).toBeCloseTo((1 / 21) * 100);
    expect(summary.rows[1]?.percent).toBe(0);
    expect(summary.rows[2]?.percent).toBe(0);
  });

  it("counts Home qaza in prayer percent but not on-time percent, and keeps makeup outside period percent", () => {
    let state = createEmptyTracker();
    state = updatePrayer(state, "2026-11-21", "fajr", "with_jamat");
    state = updatePrayer(state, "2026-11-21", "zuhr", "without_jamat");
    state = updatePrayer(state, "2026-11-21", "asr", "home_on_time");
    state = updatePrayer(state, "2026-11-21", "maghrib", "home_qaza");
    state = updatePrayer(state, "2026-11-21", "isha", "missed");
    state.makeup.fajr = 5;
    const summary = buildPeriodSummary(state, "month", "2026-11-21", "2026-11-21");

    expect(summary.prayerPercent).toBeCloseTo((4 / 105) * 100);
    expect(summary.onTimePercent).toBeCloseTo((3 / 105) * 100);
    expect(summary.totalOffered).toBe(9);
  });

  it("exports a JSON backup that can be validated before replacing local records", () => {
    const state = updatePrayer(createEmptyTracker(), "2026-11-21", "fajr", "home_qaza");
    const restored = parseTrackerBackup(JSON.parse(createBackupText(state, "2026-11-21T00:00:00.000Z")));

    expect(restored?.days["2026-11-21"]?.prayers.fajr).toBe("home_qaza");
    expect(parseTrackerBackup({ schemaVersion: 2, state })).toBeNull();
  });
});