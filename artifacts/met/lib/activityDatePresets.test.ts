import { getActivityDatePreset } from "./activityDatePresets";

describe("getActivityDatePreset", () => {
  it("sets tomorrow at 7 PM in local time", () => {
    const now = new Date(2026, 11, 9, 10, 15);
    const result = getActivityDatePreset("tomorrow", now);

    expect(result.getDate()).toBe(10);
    expect(result.getHours()).toBe(19);
    expect(result.getMinutes()).toBe(0);
  });

  it("chooses the next available weekend day", () => {
    const saturdayAfternoon = new Date(2026, 11, 12, 13, 0);
    const result = getActivityDatePreset("weekend", saturdayAfternoon);

    expect(result.getDay()).toBe(0);
    expect(result.getDate()).toBe(13);
    expect(result.getHours()).toBe(12);
  });

  it("uses next Monday for the next-week preset", () => {
    const monday = new Date(2026, 11, 7, 10, 0);
    const result = getActivityDatePreset("nextWeek", monday);

    expect(result.getDate()).toBe(14);
    expect(result.getHours()).toBe(18);
  });
});
