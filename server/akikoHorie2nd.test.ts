import { describe, it, expect } from "vitest";
import { isRetiredInRoster, isHiddenRetiredReportRow } from "../client/src/lib/newBadge";
import { storeScopedStaffName, storeScopedDisplayName, GENERATED_ALIAS_TO_CANONICAL } from "../client/src/lib/stylistAlias";
import { matchesStylist } from "../client/src/hooks/useFankuruData";
import { hideRetiredSurveyOnlyRows } from "../client/src/lib/surveyOnlyFankuru";
import { buildNoReportRows } from "../client/src/lib/adminNpsRows";
import { STAFF_MASTER } from "../client/src/data/staffMaster";

// 2026-11-30 19:26 林さん「そう」：堀江院2ndの「Akiko」は退職した池内 亜希子（Aki）。堀江院2ndだけに当て、退職者として隠す
describe("堀江院2nd Akiko → 池内 亜希子（退職）", () => {
  it("名簿に 堀江院2nd の 池内 亜希子（Aki・退職）がいる", () => {
    expect(STAFF_MASTER.filter((s) => s.name === "池内 亜希子")).toEqual([
      expect.objectContaining({ store: "堀江院2nd", displayName: "Aki", status: "retired" }),
    ]);
  });
  it("堀江院2nd の Akiko は池内 亜希子に引ける・当たる", () => {
    expect(storeScopedStaffName("堀江院2nd", "Akiko")).toBe("池内 亜希子");
    expect(storeScopedStaffName("堀江院2nd", "akiko")).toBe("池内 亜希子");
    expect(storeScopedDisplayName("堀江院2nd", "Akiko")).toBe("Aki");
    expect(matchesStylist("Akiko", "Aki", "堀江院2nd")).toBe(true);
    expect(matchesStylist("Akiko", "池内 亜希子", "堀江院2nd")).toBe(true);
  });
  it("堀江院2nd の Akiko は退職者（全期間・各月とも一覧から隠す）", () => {
    expect(isRetiredInRoster("Akiko", "堀江院2nd")).toBe(true);
    expect(hideRetiredSurveyOnlyRows([{ name: "Akiko", store: "堀江院2nd" }])).toEqual([]);
  });
  it("管理者の「月末報告書なし」行：堀江院2nd の Akiko は出ず、堀江院の Akiko は出る", () => {
    const rows = buildNoReportRows(
      [
        { staff: "Akiko", storeShort: "堀江院2nd" },
        { staff: "Akiko", storeShort: "堀江院" },
      ] as any,
      []
    );
    expect(rows.map((r) => `${r.store}/${r.name}`)).toEqual(["堀江院/Akiko"]);
  });
  it("堀江院の Akiko（小池明子・在籍）は別人のまま：退職扱いしない・池内さんに当てない", () => {
    expect(storeScopedStaffName("堀江院", "Akiko")).toBeUndefined();
    expect(isRetiredInRoster("Akiko", "堀江院")).toBe(false);
    expect(isRetiredInRoster("小池明子", "堀江院")).toBe(false);
    expect(isHiddenRetiredReportRow("小池明子", "堀江院", "2026-10", "all")).toBe(false);
    expect(matchesStylist("Akiko", "Akiko", "堀江院")).toBe(true);
    // 注: matchesStylist("Akiko", "池内 亜希子", "堀江院") は名簿の店舗と違う店舗を渡す呼び方で、変更前から true（画面は同じ店舗の人同士しか照合しない）
    expect(hideRetiredSurveyOnlyRows([{ name: "Akiko", store: "堀江院" }])).toEqual([{ name: "Akiko", store: "堀江院" }]);
    expect(GENERATED_ALIAS_TO_CANONICAL["akiko"]).toBeUndefined();
  });
  it("他の店舗の Akiko は退職扱いしない", () => {
    for (const st of ["福島院", "高槻院", "姪浜院", "土橋院", "春日院"]) {
      expect(isRetiredInRoster("Akiko", st)).toBe(false);
      expect(storeScopedStaffName(st, "Akiko")).toBeUndefined();
    }
  });
  it("在籍者は全員、退職扱いにならない", () => {
    for (const s of STAFF_MASTER.filter((x) => x.status === "active")) {
      expect(isRetiredInRoster(s.name, s.store)).toBe(false);
      if (s.displayName) expect(isRetiredInRoster(s.displayName, s.store)).toBe(false);
    }
  });
});
