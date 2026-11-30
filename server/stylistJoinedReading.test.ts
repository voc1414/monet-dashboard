import { describe, it, expect } from "vitest";
import { matchesStylist } from "../client/src/hooks/useFankuruData";
import { isJoinedReadingAlias } from "../client/src/lib/stylistAlias";

// 姓名結合の読みのつなぎ目をまたいだ字で別人に当てない（姪浜院 尾上みゆき「オガ[ミミ]ユキ」×「ミミ」）
describe("姓名結合の読みは「入力がそれを含む」向きだけで部分一致に使う", () => {
  it("「ミミ」「みみ」は尾上みゆきに当たらない（店舗あり・なし）", () => {
    for (const t of ["ミミ", "みみ"]) {
      expect(matchesStylist(t, "尾上みゆき", "姪浜院")).toBe(false);
      expect(matchesStylist(t, "尾上みゆき", "堀江院2nd")).toBe(false);
      expect(matchesStylist(t, "尾上みゆき")).toBe(false);
    }
  });
  it("尾上みゆきの本来の書き方は今までどおり当たる", () => {
    for (const t of ["尾上みゆき", "尾上 みゆき", "みゆき", "ミユキ", "Miyuki", "おがみ", "オガミ", "おがみみゆき", "オガミミユキ", "ogamimiyuki", "みゆ", "ミユ", "尾上"]) {
      expect(matchesStylist(t, "尾上みゆき", "姪浜院"), t).toBe(true);
    }
  });
  it("堀江院2nd の「ミミ」は安達 まり（Mimi）のまま", () => {
    expect(matchesStylist("ミミ", "Mimi", "堀江院2nd")).toBe(true);
  });
  it("姓名結合の読みの判定", () => {
    expect(isJoinedReadingAlias("オガミミユキ")).toBe(true);
    expect(isJoinedReadingAlias("おがみ")).toBe(false);
    expect(isJoinedReadingAlias("みゆき")).toBe(false);
  });
});
