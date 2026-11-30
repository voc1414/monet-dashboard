import { describe, it, expect } from "vitest";
import { matchesStylist, normalizeStylistName, fankuruRowName } from "../client/src/hooks/useFankuruData";
import { GENERATED_ALIAS_TO_CANONICAL, aliasKey, storeScopedDisplayName } from "../client/src/lib/stylistAlias";
import { npsStaffKey, isNpsRecordOfStaff } from "../client/src/lib/npsStaffMatch";
import { addFankuruSurveyOnlyRows, type SurveyOnlyRow } from "../client/src/lib/surveyOnlyFankuru";
import { STAFF_MASTER } from "../client/src/data/staffMaster";

// 2026-11-30 18:20 林さん「おなじです」：堀江院2ndのファンくる「ミミ」は安達 まり（Mimi）。堀江院2ndだけに当てる
describe("店舗を限った別名（堀江院2nd ミミ → 安達 まり）", () => {
  it("名簿に 堀江院2nd の 安達 まり（表示名 Mimi・在籍）がいる", () => {
    expect(STAFF_MASTER.filter((s) => s.name === "安達 まり")).toEqual([
      expect.objectContaining({ store: "堀江院2nd", displayName: "Mimi", status: "active" }),
    ]);
  });
  it("ファンくるの「ミミ」は 堀江院2nd で 安達 まり（表示名 Mimi・氏名どちらでも）に当たる", () => {
    expect(matchesStylist("ミミ", "Mimi", "堀江院2nd")).toBe(true);
    expect(matchesStylist("ミミ", "安達 まり", "堀江院2nd")).toBe(true);
  });
  it("従来の名前（ファンくる・NPSの「Mimi」）も今までどおり当たる", () => {
    expect(matchesStylist("Mimi", "Mimi", "堀江院2nd")).toBe(true);
    expect(matchesStylist("Mimi", "安達 まり", "堀江院2nd")).toBe(true);
    // NPS は「店舗＋名前」で引く。NPS の担当者名は「Mimi」（2026-11-30 時点の回答に「ミミ」は無い）
    expect(isNpsRecordOfStaff({ staff: "Mimi", storeShort: "堀江院2nd" }, "Mimi", "堀江院2nd")).toBe(true);
    expect(npsStaffKey("Mimi", "堀江院2nd")).toBe(npsStaffKey("Mimi", "堀江院2nd"));
  });
  it("堀江院2ndの他の人には当たらない", () => {
    for (const s of STAFF_MASTER.filter((x) => x.store === "堀江院2nd" && x.name !== "安達 まり")) {
      expect(matchesStylist("ミミ", s.displayName || s.name, "堀江院2nd")).toBe(false);
    }
  });
  it("他の店舗のミミは誰にも寄せない", () => {
    // 姪浜院 尾上 みゆき は今回の変更より前から「ミミ」に当たる（既存の照合のまま・この変更では触らない）
    const preExisting = new Set(["姪浜院 尾上みゆき"]);
    for (const s of STAFF_MASTER.filter((x) => x.store !== "堀江院2nd" && !preExisting.has(`${x.store} ${x.name}`))) {
      expect(matchesStylist("ミミ", s.displayName || s.name, s.store)).toBe(false);
    }
    expect(GENERATED_ALIAS_TO_CANONICAL[aliasKey("ミミ")]).toBeUndefined();
    expect(normalizeStylistName("ミミ")).toBe("ミミ");
    expect(storeScopedDisplayName("堀江院", "ミミ")).toBeUndefined();
    expect(fankuruRowName("堀江院", "ミミ")).toBe("ミミ");
  });
  it("ファンくる名から行を作るときは 堀江院2nd だけ Mimi にそろえる", () => {
    expect(fankuruRowName("堀江院2nd", "ミミ")).toBe("Mimi");
  });
  it("未提出欄：NPSの Mimi 行があれば ミミ の回答はそこに数え、ミミ の行は出ない", () => {
    const found = new Map<string, SurveyOnlyRow>([["k", { name: "Mimi", store: "堀江院2nd", fankuruCount: 0 }]]);
    addFankuruSurveyOnlyRows(found, { 堀江院2nd: [{ stylist: "ミミ", yearMonth: "2026-11" }] }, ["2026-11"], () => false);
    expect(Array.from(found.values())).toEqual([{ name: "Mimi", store: "堀江院2nd", fankuruCount: 1 }]);
  });
  it("福島院 miki の扱いは変わらない", () => {
    expect(matchesStylist("miki", "Mika", "福島院")).toBe(true);
    expect(matchesStylist("miki", "Mika", "堀江院")).toBe(false);
  });
});
