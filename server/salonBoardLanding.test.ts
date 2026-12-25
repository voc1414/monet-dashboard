import { describe, expect, it } from "vitest";
import { boardLandingKeys, landsOnSalonBoard } from "../client/src/lib/salonBoardLanding";

describe("データ点検「サロンボードに着地しない」", () => {
  const keys = boardLandingKeys([
    { storeName: "姪浜院", stylist: "山田 沙也香" },
    { storeName: "春日院", stylist: "Mizuki" },
    { storeName: "福島院", stylist: "Mika" },
  ]);
  it("店舗を限った別名（前の表示名）でも、同じ店舗なら着地する", () => {
    expect(landsOnSalonBoard(keys, "姪浜院", "Yamada")).toBe(true);
    expect(landsOnSalonBoard(keys, "姪浜院", "山田 沙也香")).toBe(true);
    // 報告書が前の表示名、サロンボードが今の表示名
    expect(landsOnSalonBoard(keys, "春日院", "水城 ヒロ子")).toBe(true);
  });
  it("別名を他の店舗には使わない・本当に外れている人は出す", () => {
    expect(landsOnSalonBoard(keys, "福島院", "Yamada")).toBe(false);
    expect(landsOnSalonBoard(boardLandingKeys([{ storeName: "福島院", stylist: "山田 沙也香" }]), "福島院", "Yamada")).toBe(false);
    expect(landsOnSalonBoard(keys, "春日院", "Mika")).toBe(false);
    expect(landsOnSalonBoard(keys, "姪浜院", "架空 花子")).toBe(false);
  });
});
