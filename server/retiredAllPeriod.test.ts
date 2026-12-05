import { describe, it, expect } from "vitest";
import { isHiddenRetiredReportRow, isHiddenInPublicSummary } from "../client/src/lib/newBadge";
import { STAFF_MASTER } from "../client/src/data/staffMaster";

// 2026-11-30 林さん「退職した人は全期間でも隠して」：月末報告書の行は、全期間だけ名簿で退職の人を（退職月が空欄でも）外す。各月は退職月で判定のまま
describe("月末報告書の行の退職判定（スタッフ一覧本表・店舗詳細・雇用形態別ランキング）", () => {
  it("全期間：退職月が空欄の退職者（堀江院 西本 美華＝Mika）を外す", () => {
    expect(isHiddenRetiredReportRow("西本 美華", "堀江院", "2026-06", "all")).toBe(true);
    expect(isHiddenRetiredReportRow("Mika", "堀江院", "2026-06", "all")).toBe(true);
  });
  it("全期間：退職月より前の月の行も外す（福島院 Hitomi・堀江院2nd Hiromi）", () => {
    expect(isHiddenRetiredReportRow("Hitomi", "福島院", "2026-03", "all")).toBe(true);
    expect(isHiddenRetiredReportRow("Hiromi", "堀江院2nd", "2026-05", "all")).toBe(true);
  });
  it("各月・複数月は今までどおり退職月で判定（退職前の月は残す・退職月以降は外す）", () => {
    expect(isHiddenRetiredReportRow("Hitomi", "福島院", "2026-03", ["2026-03"])).toBe(false);
    expect(isHiddenRetiredReportRow("Hitomi", "福島院", "2026-04", ["2026-04"])).toBe(true);
    expect(isHiddenRetiredReportRow("Hiromi", "堀江院2nd", "2026-05", ["2026-05", "2026-06"])).toBe(false);
    // 退職月が空欄の人は、各月では今までどおり残る
    expect(isHiddenRetiredReportRow("西本 美華", "堀江院", "2026-06", ["2026-06"])).toBe(false);
  });
  it("全期間でも在籍者は残す（同じ呼び名の別店舗：福島院 Mika・高槻院 Hiromi）", () => {
    expect(isHiddenRetiredReportRow("Mika", "福島院", "2026-10", "all")).toBe(false);
    expect(isHiddenRetiredReportRow("松野 美香", "福島院", "2026-10", "all")).toBe(false);
    expect(isHiddenRetiredReportRow("Hiromi", "高槻院", "2026-10", "all")).toBe(false);
  });
  it("全期間でも一覧の表示対象は全員残る（氏名・表示名とも）", () => {
    for (const s of STAFF_MASTER.filter((x) => x.status === "active" && !isHiddenInPublicSummary(x.name, x.store))) {
      expect(isHiddenRetiredReportRow(s.name, s.store, "2026-10", "all")).toBe(false);
      if (s.displayName) expect(isHiddenRetiredReportRow(s.displayName, s.store, "2026-10", "all")).toBe(false);
    }
  });
  it("一覧除外は既存の表示1人・対象店舗だけ。月別報告は残る", () => {
    const affected = STAFF_MASTER.filter((s) => isHiddenInPublicSummary(s.name, s.store));
    expect(affected).toHaveLength(1);
    const [s] = affected;
    expect(isHiddenInPublicSummary(s.displayName, s.store)).toBe(true);
    expect(isHiddenInPublicSummary(s.displayName, "別店舗")).toBe(false);
    expect(isHiddenRetiredReportRow(s.name, s.store, "2026-07", "all")).toBe(true);
    expect(isHiddenRetiredReportRow(s.name, s.store, "2026-07", ["2026-07"])).toBe(false);
  });
});
