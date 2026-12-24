import { describe, it, expect } from "vitest";
import { matchesStylist, normalizeStylistName, fankuruRowName } from "../client/src/hooks/useFankuruData";
import { GENERATED_ALIAS_TO_CANONICAL, aliasKey } from "../client/src/lib/stylistAlias";
import { addFankuruSurveyOnlyRows, type SurveyOnlyRow } from "../client/src/lib/surveyOnlyFankuru";
import { STAFF_MASTER } from "../client/src/data/staffMaster";

// 2026-12-21 に届いた堀江院のファンくる「YOU」が名簿の誰とも結び付かず、「YOU」だけの行ができて
// 照合の NPS-L2・NPS-S1 が不一致になった。末次 優香（Yu）に、堀江院だけで当てる
describe("店舗を限った別名（堀江院 YOU → 末次 優香）", () => {
  it("名簿に 堀江院 の 末次 優香（表示名 Yu・在籍）がいる", () => {
    expect(STAFF_MASTER.filter((s) => s.name === "末次 優香")).toEqual([
      expect.objectContaining({ store: "堀江院", displayName: "Yu", status: "active" }),
    ]);
  });
  it("堀江院では Yu の行・Yu のページに入る", () => {
    expect(fankuruRowName("堀江院", "YOU")).toBe("Yu");
    expect(matchesStylist("YOU", "Yu", "堀江院")).toBe(true);
    expect(matchesStylist("YOU", "末次 優香", "堀江院")).toBe(true);
  });
  it("堀江院の他の人・他の店舗の人には当たらない", () => {
    for (const s of STAFF_MASTER.filter((x) => x.name !== "末次 優香")) {
      expect(matchesStylist("YOU", s.displayName || s.name, s.store)).toBe(false);
    }
    expect(GENERATED_ALIAS_TO_CANONICAL[aliasKey("YOU")]).toBeUndefined();
    expect(normalizeStylistName("YOU")).toBe("YOU");
    expect(fankuruRowName("福島院", "YOU")).toBe("YOU");
  });
  it("Yu の行があれば YOU の回答はそこに数え、YOU の行は出ない", () => {
    const found = new Map<string, SurveyOnlyRow>([["k", { name: "Yu", store: "堀江院", fankuruCount: 0 }]]);
    addFankuruSurveyOnlyRows(found, { 堀江院: [{ stylist: "YOU", yearMonth: "2026-12" }] }, ["2026-12"], () => false);
    expect(Array.from(found.values())).toEqual([{ name: "Yu", store: "堀江院", fankuruCount: 1 }]);
  });
});
