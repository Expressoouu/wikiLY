import { describe, expect, it } from "vitest";
import { addMonths, daysBetween, weekDays } from "./dates";
import { clock, duration } from "./timer";
import { rollOver, type Task } from "./store";

describe("weekDays", () => {
  it("starts on Monday", () => {
    expect(weekDays("2026-11-14")[0]).toBe("2026-11-09"); // a Saturday
    expect(weekDays("2026-11-15")[6]).toBe("2026-11-15"); // Sunday is last
  });
  it("crosses month and year boundaries", () => {
    expect(weekDays("2026-12-31")).toEqual([
      "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31",
      "2027-01-01", "2027-01-02", "2027-01-03",
    ]);
  });
});

describe("rollOver", () => {
  const t = (id: string, date: string, done: boolean): Task => ({ id, text: id, date, done });
  it("moves undone past tasks to today, leaves the rest", () => {
    const out = rollOver([t("a", "2026-11-10", false), t("b", "2026-11-10", true), t("c", "2026-11-20", false)], "2026-11-14");
    expect(out.map((x) => x.date)).toEqual(["2026-11-14", "2026-11-10", "2026-11-20"]);
  });
  it("leaves routine tasks on their day", () => {
    const r: Task = { ...t("r", "2026-11-10", false), routineId: "x" };
    expect(rollOver([r], "2026-11-14")[0].date).toBe("2026-11-10");
  });
});

describe("time formatting", () => {
  it("formats clock and duration", () => {
    expect(clock(3725000)).toBe("1:02:05");
    expect(clock(1462000)).toBe("24:22");
    expect(duration(3725000)).toBe("1h 02m");
    expect(duration(300000)).toBe("5m");
    expect(duration(5000)).toBe("5s");
  });
});

describe("lock-in dates", () => {
  it("adds months, clamping to month end", () => {
    expect(addMonths("2026-11-15", 5)).toBe("2027-04-15");
    expect(addMonths("2026-08-31", 6)).toBe("2027-02-28");
  });
  it("counts days across a DST change", () => {
    expect(daysBetween("2026-11-15", "2027-04-15")).toBe(151);
  });
});
