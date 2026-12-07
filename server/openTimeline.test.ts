import { describe, expect, it } from "vitest";
import { buildOpenTimeline, daysUntilOpen, todayYmd } from "../client/src/lib/openTimeline";
import type { StoreRow } from "../client/src/lib/recruitSummary";

function row(store: string, selecting = 0, plannedStaff = 0, plannedPart = 0): StoreRow {
  const emp = (staff: number, part: number) => ({
    社員: staff, 正社員: staff, 時短: 0, 日短: 0, パート: part, 未設定: 0, total: staff + part,
  });
  return {
    store,
    active: emp(0, 0),
    planned: emp(plannedStaff, plannedPart),
    selecting,
    selectingByStage: {},
    plannedByStage: {},
    naitei: 0,
    other: {},
    activeNotOnDashboard: 0,
    rowTotal: selecting + plannedStaff + plannedPart,
  };
}

const TODAY = "2026-11-29";

describe("開店までの日数", () => {
  it("Asia/Tokyo の今日は 0、翌日は 1", () => {
    expect(todayYmd(new Date("2026-11-28T15:30:00Z"))).toBe("2026-11-29");
    expect(todayYmd(new Date("2026-11-29T14:59:00Z"))).toBe("2026-11-29");
    expect(daysUntilOpen("2026-11-29", TODAY)).toBe(0);
    expect(daysUntilOpen("2026-11-30", TODAY)).toBe(1);
    expect(daysUntilOpen("2026-12-21", TODAY)).toBe(22);
    expect(daysUntilOpen("2026-11-12", TODAY)).toBe(-17);
  });
});

describe("開店タイムラインの並び", () => {
  const master = [
    { name: "春日院", openedOn: "2026-11-12", seats: 4, idealStaff: null, idealPart: null },
    { name: "本通り院", openedOn: "2026-12-21", seats: 4, idealStaff: null, idealPart: null },
    { name: "高崎院", openedOn: null, seats: 4, idealStaff: null, idealPart: null },
    { name: "芦屋院", openedOn: null, seats: 4, idealStaff: null, idealPart: null },
  ];

  it("今日以降は日付の昇順。過去はこれからの一覧に入れない。未定は未定へ", () => {
    const tl = buildOpenTimeline(master, [row("本通り院", 2), row("岡山新店", 1, 1, 0), row("店舗未定", 3)], TODAY);
    expect(tl.upcoming.map((e) => e.store)).toEqual(["本通り院"]);
    expect(tl.next?.store).toBe("本通り院");
    expect(tl.next?.days).toBe(22);
    expect(tl.past.map((e) => e.store)).toEqual(["春日院"]);
    expect(tl.undated.map((e) => e.store)).toEqual(["芦屋院", "岡山新店", "高崎院"]);
    expect(tl.upcoming[0].row.selecting).toBe(2);
    expect(tl.undated.find((e) => e.store === "岡山新店")?.row.planned.社員).toBe(1);
  });

  it("今日開店の店はこれからの先頭（あと 0日）", () => {
    const tl = buildOpenTimeline(
      [{ name: "当日院", openedOn: TODAY, seats: null, idealStaff: null, idealPart: null }],
      [],
      TODAY,
    );
    expect(tl.upcoming.map((e) => [e.store, e.days])).toEqual([["当日院", 0]]);
    expect(tl.past).toEqual([]);
  });
});
