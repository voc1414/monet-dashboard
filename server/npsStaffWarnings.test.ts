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

  it("名簿にいる人は、月末報告書がまだ無くても注意に出さない。店舗か月が違えば出す", () => {
    const person = { store: "新店院", name: "試験 花", displayName: "はな", kana: "", status: "active", retiredMonth: null } as const;
    const moved = { ...person, name: "試験 月", displayName: "つき", storeHistory: "旧店院 〜2026-11 / 新店院 2026-12〜" };
    const left = { ...person, name: "試験 雪", displayName: "ゆき", status: "retired", retiredMonth: "2026-12" } as const;
    const answer = (staff: string, storeShort: string, date?: string) => ({ staff, storeShort, date });
    const warn = (...rows: ReturnType<typeof answer>[]) =>
      collectUnmatchedNpsWarnings(rows, activeRoster, key, [person, moved, left]).map((w) => `${w.store}/${w.staff}:${w.count}`);
    expect(warn(answer("はな", "新店院", "2026/12/01"), answer("試験花", "新店院", "2026/12/01"), answer("つき", "新店院", "2026/12/01"), answer("つき", "旧店院", "2026/11/05"))).toEqual([]);
    expect(warn(answer("はな", "旧店院", "2026/12/01"))).toEqual(["旧店院/はな:1"]);
    expect(warn(answer("つき", "旧店院", "2026/12/01"))).toEqual(["旧店院/つき:1"]);
    expect(warn(answer("ゆき", "新店院", "2026/12/01"))).toEqual(["新店院/ゆき:1"]);
    expect(warn(answer("はな", "新店院"))).toEqual(["新店院/はな:1"]);
  });

  it("本通り院（12月開店）の名簿の人は注意に出ない", () => {
    expect(collectUnmatchedNpsWarnings([{ staff: "ともこ", storeShort: "本通り院", date: "2026/12/01" }], activeRoster, key)).toEqual([]);
    expect(collectUnmatchedNpsWarnings([{ staff: "ともこ", storeShort: "土橋院", date: "2026/12/01" }], activeRoster, key)).toHaveLength(1);
  });

  it("continues to warn on an unknown name", () => {
    expect(collectUnmatchedNpsWarnings([{ staff: "未登録サンプル", storeShort: "試験院" }], activeRoster, key))
      .toEqual([{ staff: "未登録サンプル", store: "試験院", count: 1 }]);
  });
});
