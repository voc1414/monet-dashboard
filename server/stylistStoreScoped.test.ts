import { describe, it, expect } from "vitest";
import { matchesStylist, normalizeStylistName } from "../client/src/hooks/useFankuruData";
import { GENERATED_ALIAS_TO_CANONICAL } from "../client/src/lib/stylistAlias";
import { STAFF_MASTER } from "../client/src/data/staffMaster";

// 2026-11-30 林さん「mikiは mikaの間違いかな」「mikiの紐づけもやってOK」：福島院のファンくる「miki」だけを松野 美香に当てる
describe("店舗を限った打ち間違い（福島院 miki → 松野 美香）", () => {
  it("福島院の miki は松野 美香（表示名 Mika・氏名どちらでも）に当たる", () => {
    expect(matchesStylist("miki", "Mika", "福島院")).toBe(true);
    expect(matchesStylist("miki", "松野 美香", "福島院")).toBe(true);
    expect(matchesStylist("Miki", "Mika", "福島院")).toBe(true);
  });
  it("福島院の他の人には当たらない", () => {
    for (const n of ["Kaede", "Hiroko", "Yoshie", "Yukiko", "Kayo"]) expect(matchesStylist("miki", n, "福島院")).toBe(false);
  });
  it("他の店舗の miki は誰にも寄せない（堀江院の Mika＝西本 美華にも当てない）", () => {
    expect(matchesStylist("miki", "Mika", "堀江院")).toBe(false);
    expect(GENERATED_ALIAS_TO_CANONICAL["miki"]).toBeUndefined();
    expect(normalizeStylistName("miki")).toBe("miki");
  });
  it("従来の当て方は変わらない（Mika・みか は店舗内で松野 美香）", () => {
    expect(matchesStylist("Mika", "Mika", "福島院")).toBe(true);
    expect(matchesStylist("みか", "Mika", "福島院")).toBe(true);
  });
});

describe("名簿の店舗（Notion 2026-11-30 17:22 に変更）", () => {
  it("山田さやか（表示名 Yamada）は春日院。姪浜院の在籍者には居ない", () => {
    const e = STAFF_MASTER.filter((s) => s.name === "山田さやか");
    expect(e).toEqual([expect.objectContaining({ store: "春日院", displayName: "Yamada", status: "active" })]);
  });
});
