// The console's dates: one odd value in a live record (a day with a time, a
// Date from the database driver, an empty or garbled string) shows as a date
// or as "—", and never takes the console page down. Production threw
// "RangeError: Invalid time value" on /console right after sign-in.

import { describe, expect, it } from "vitest";
import { dayParts, fmtClock, fmtDate, fmtTime, istDay, toDate } from "@/components/console/ui";

describe("console dates", () => {
  it("reads a bare day, a day with a time, a timestamp and a Date", () => {
    expect(fmtDate("2026-12-18")).toBe("18 Dec 2026");
    expect(fmtDate("2026-12-18T00:00:00")).toBe("18 Dec 2026");
    expect(fmtDate("2026-12-18T00:00:00.000Z")).toBe("18 Dec 2026");
    expect(fmtDate(new Date("2026-12-18T10:00:00+05:30"))).toBe("18 Dec 2026");
    expect(istDay("2026-12-12T20:00:00Z")).toBe("2026-12-13");
    expect(istDay(new Date("2026-12-12T10:00:00Z"))).toBe("2026-12-12");
    expect(fmtTime("2026-12-12T09:30:00Z")).toMatch(/12 Dec/);
    expect(dayParts("2027-01-19T00:00:00")).toEqual({ month: "Jan", day: "19", weekday: "Tue" });
  });

  it("shows a dash for anything that is not a date, without throwing", () => {
    for (const bad of [undefined, null, "", "  ", "next week", "2026-13-45x", {}, Number.NaN, new Date("nope")]) {
      expect(() => fmtDate(bad)).not.toThrow();
      expect(fmtDate(bad)).toBe("—");
      expect(fmtTime(bad)).toBe("—");
      expect(fmtClock(bad)).toBe("—");
      expect(istDay(bad)).toBe("");
      expect(dayParts(bad)).toBeNull();
      expect(toDate(bad)).toBeNull();
    }
  });
});
