import { describe, expect, it } from "vitest";
import { lineSnapshotGaps } from "../client/src/lib/lineSnapshotGaps";
const rows = (date: string, tags: string[], botId = "one") =>
  tags.map(tagId => ({ date, tagId, botId, category: "集客" }));
const range = ["2026-11-29", "2026-11-29", "2026-12-01"] as const;
describe("lineSnapshotGaps", () => {
  it("finds five missing tags without calling the partial day zero", () => {
    const tags = Array.from({length: 24}, (_, i) => String(i));
    expect(lineSnapshotGaps([...rows("2026-11-28", tags), ...rows("2026-11-29", tags.slice(0,19)), ...rows("2026-11-30", tags)], ...range))
      .toEqual([{ date: "2026-11-29", missingTags: 5 }]);
  });
  it("ignores tag launches and retirements, and duplicate rows", () => {
    expect(lineSnapshotGaps([...rows("2026-11-28", ["base","retired"]), ...rows("2026-11-29", ["base","base"]), ...rows("2026-11-30", ["base","new"])], ...range)).toEqual([]);
  });
  it("does not duplicate the whole-day warning or use the current day", () => {
    expect(lineSnapshotGaps([...rows("2026-11-28", ["base"]), ...rows("2026-11-30", ["base"])], ...range)).toEqual([]);
    expect(lineSnapshotGaps([...rows("2026-11-28", ["a","b"]),...rows("2026-11-29",["a"]), ...rows("2026-11-30", ["a","b"])], range[0], range[1], "2026-11-30")).toEqual([]);
  });
  it("uses bot-qualified keys, respects range, and handles month rollover", () => {
    const input = [...rows("2026-11-30",["a"]),...rows("2026-12-01",["a"],"two"),...rows("2026-12-02",["a"])];
    expect(lineSnapshotGaps(input,"2026-12-01","2026-12-01","2026-12-03")).toEqual([{date:"2026-12-01",missingTags:1}]);
    expect(lineSnapshotGaps(input,"2026-12-02","2026-12-02","2026-12-03")).toEqual([]);
  });
});
