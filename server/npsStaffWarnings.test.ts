import { describe, expect, it } from "vitest";
import { collectUnmatchedNpsWarnings, isKnownRetiredNpsChoice } from "@/lib/npsStaffWarnings";

const key = (s: string) => s.replace(/\s/g, "").toLowerCase();
const activeRoster = ["現役掲載済み"];

describe("NPS roster warnings", () => {
  it("omits only the confirmed retired identity in the matching store, even without a retirement month", () => {
    expect(isKnownRetiredNpsChoice("Ｍｉｎａｈｏ", "堀江院 2nd")).toBe(true);
    expect(isKnownRetiredNpsChoice("Minaho", "堀江院")).toBe(false);
    expect(isKnownRetiredNpsChoice("Mimi", "堀江院2nd")).toBe(false);
    expect(isKnownRetiredNpsChoice("Minaho", "")).toBe(false);
  });

  it("does not hide ambiguous local identities", () => {
    const identity = { store: "試験院", name: "試験名1", displayName: "Alias", kana: "", status: "retired" } as const;
    expect(isKnownRetiredNpsChoice("Alias", "試験院", [
      identity, { ...identity, name: "試験名2", status: "active" },
    ])).toBe(false);
  });

  it("keeps historical answers, active omissions, and other stores distinct", () => {
    const historical = Array.from({ length: 11 }, () => Object.freeze({ staff: "Minaho", storeShort: "堀江院2nd" }));
    const records = Object.freeze([
      ...historical,
      { staff: "Mimi", storeShort: "堀江院2nd" },
      { staff: "Mimi", storeShort: "堀江院2nd" },
      { staff: "Minaho", storeShort: "堀江院" },
      { staff: "現役掲載済み", storeShort: "堀江院2nd" },
      { staff: "選択しない", storeShort: "堀江院2nd" },
    ]);
    expect(collectUnmatchedNpsWarnings(records, activeRoster, key)).toEqual([
      { staff: "Mimi", store: "堀江院2nd", count: 2 },
      { staff: "Minaho", store: "堀江院", count: 1 },
    ]);
    expect(records.filter((r) => r.staff === "Minaho" && r.storeShort === "堀江院2nd")).toEqual(historical);
  });

  it("continues to warn on an unknown name", () => {
    expect(collectUnmatchedNpsWarnings([{ staff: "未登録サンプル", storeShort: "試験院" }], activeRoster, key))
      .toEqual([{ staff: "未登録サンプル", store: "試験院", count: 1 }]);
  });
});
