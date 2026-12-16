import { describe, it, expect } from "vitest";
import { fankuruRowName, normalizeStylistName } from "../client/src/hooks/useFankuruData";
import { GENERATED_ALIAS_TO_CANONICAL, uniqueDisplayNameInStore } from "../client/src/lib/stylistAlias";

// 2026-12-16 林さん了承「この直し方で進めて」：ファンくるの担当者名を店舗の中で名簿の表示名にそろえる。
// 福島院 12/14 の「カエデ」が「カエデ」のまま行になり、照合で「名簿にいない行」と数えられていた。
describe("ファンくるの担当者名を店舗の中でそろえる", () => {
  it("「かえで」は2店舗にいるので全店舗の逆引きには載らない（前提）", () => {
    expect(GENERATED_ALIAS_TO_CANONICAL["かえで"]).toBeUndefined();
    expect(normalizeStylistName("カエデ")).toBe("カエデ");
  });
  it("福島院・堀江院の「カエデ」はその店舗の Kaede になる", () => {
    expect(fankuruRowName("福島院", "カエデ")).toBe("Kaede");
    expect(fankuruRowName("福島院", "かえで")).toBe("Kaede");
    expect(fankuruRowName("堀江院", "カエデ")).toBe("Kaede");
  });
  it("敬称つきでも店舗の中で決まれば寄せる", () => {
    expect(fankuruRowName("福島院", "カエデさん")).toBe("Kaede");
  });
  it("その店舗にいない読みは今までどおり（寄せない）", () => {
    expect(uniqueDisplayNameInStore("春日院", "カエデ")).toBeUndefined();
    expect(fankuruRowName("春日院", "カエデ")).toBe("カエデ");
  });
  it("全店舗で一意な名前・店舗を限った別名は今までどおり", () => {
    expect(fankuruRowName("福島院", "カヨ")).toBe(normalizeStylistName("カヨ"));
    expect(fankuruRowName("福島院", "miki")).toBe("Mika");
  });
});
