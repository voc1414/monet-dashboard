import { describe, it, expect, vi } from "vitest";
import { fankuruRowName } from "../client/src/hooks/useFankuruData";
import { storeScopedDisplayName } from "../client/src/lib/stylistAlias";
import { addFankuruSurveyOnlyRows, type SurveyOnlyRow } from "../client/src/lib/surveyOnlyFankuru";

// 2026-11-30 林さん「mikiの紐づけもやってOK」：ファンくる名から行を作るとき、福島院の miki だけ名簿の表示名 Mika にそろえる
const notReported = () => false;

describe("ファンくる名から行を作るときの名前（店舗付き）", () => {
  it("福島院の miki は名簿の表示名 Mika", () => {
    expect(storeScopedDisplayName("福島院", "miki")).toBe("Mika");
    expect(storeScopedDisplayName("福島院", "Miki")).toBe("Mika");
    expect(fankuruRowName("福島院", "miki")).toBe("Mika");
  });
  it("他の店舗の miki は今までどおり miki", () => {
    for (const st of ["堀江院", "春日院", "姪浜院", "土橋院", ""]) {
      expect(storeScopedDisplayName(st, "miki")).toBeUndefined();
      expect(fankuruRowName(st, "miki")).toBe("miki");
    }
  });
  it("福島院の他の名前は今までどおり", () => {
    expect(storeScopedDisplayName("福島院", "Mika")).toBeUndefined();
    expect(fankuruRowName("福島院", "Kaede")).toBe("Kaede");
  });
});

describe("スタッフ表示「月末報告書 未提出」欄のファンくる分", () => {
  it("福島院 11月：miki の回答だけ（報告書なし・NPSなし）でも miki の行は出ず、Mika の行1つにまとまる", () => {
    const found = new Map<string, SurveyOnlyRow>();
    addFankuruSurveyOnlyRows(
      found,
      { 福島院: [{ stylist: "miki", yearMonth: "2026-11" }, { stylist: "miki", yearMonth: "2026-11" }, { stylist: "miki", yearMonth: "2026-10" }] },
      ["2026-11"],
      notReported
    );
    const rows = Array.from(found.values());
    expect(rows.map((r) => r.name)).toEqual(["Mika"]);
    expect(rows[0]).toEqual({ name: "Mika", store: "福島院", fankuruCount: 2 });
  });
  it("福島院：NPSで Mika の行が既にあれば、miki はそこに数えるだけ（行は増えない）", () => {
    const found = new Map<string, SurveyOnlyRow>([["x", { name: "Mika", store: "福島院", fankuruCount: 0 }]]);
    addFankuruSurveyOnlyRows(found, { 福島院: [{ stylist: "miki", yearMonth: "2026-11" }] }, "all", notReported);
    expect(Array.from(found.values())).toEqual([{ name: "Mika", store: "福島院", fankuruCount: 1 }]);
  });
  it("福島院：Mika が報告書を出していれば miki の分は行にしない", () => {
    const found = new Map<string, SurveyOnlyRow>();
    addFankuruSurveyOnlyRows(found, { 福島院: [{ stylist: "miki", yearMonth: "2026-11" }] }, ["2026-11"], (n, s) => s === "福島院" && n === "miki");
    expect(found.size).toBe(0);
  });
  it("他の店舗の miki は今までどおり miki の行（Mika に寄せない）", () => {
    const found = new Map<string, SurveyOnlyRow>();
    addFankuruSurveyOnlyRows(found, { 堀江院: [{ stylist: "miki", yearMonth: "2026-11" }] }, ["2026-11"], notReported);
    expect(Array.from(found.values())).toEqual([{ name: "miki", store: "堀江院", fankuruCount: 1 }]);
  });
  it("期間外の回答は数えない", () => {
    const found = new Map<string, SurveyOnlyRow>();
    addFankuruSurveyOnlyRows(found, { 福島院: [{ stylist: "miki", yearMonth: "2026-10" }] }, ["2026-11"], notReported);
    expect(found.size).toBe(0);
  });
});

// 2026-11-30 林さん「退職した人は全期間でも隠して」：未提出欄でも名簿で退職の人は（退職月が空欄でも）出さない
import { hideRetiredSurveyOnlyRows } from "../client/src/lib/surveyOnlyFankuru";
vi.mock("@/data/staffMaster", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/data/staffMaster")>();
  const make = (name: string, store: string, status: "active" | "retired", retiredMonth: string | null = null) =>
    ({ name, store, displayName: name, kana: "", status, retiredMonth });
  const STAFF_MASTER = [
    make("退職テストA", "堀江院2nd", "retired"),
    make("同名テスト", "堀江院", "retired"),
    make("同名テスト", "福島院", "active"),
    make("退職テストB", "堀江院2nd", "retired", "2026-08"),
    make("退職テストC", "福島院", "retired", "2026-10"),
    make("在籍テストA", "高槻院", "active"),
    make("在籍テストB", "堀江院2nd", "active"),
    make("在籍テストC", "堀江院2nd", "active"),
    // Fixture for the explicitly configured alias in stylistAlias.ts.
    ...actual.STAFF_MASTER.filter(s => s.store === "福島院" && s.displayName === "Mika"),
  ];
  return { ...actual, STAFF_MASTER, RETIRED_FROM_MASTER: STAFF_MASTER.filter(s => s.status === "retired" && s.retiredMonth) };
});

import { STAFF_MASTER as MASTER } from "../client/src/data/staffMaster";

describe("「月末報告書 未提出」欄の退職者", () => {
  it("退職月が空欄の退職者を外す", () => {
    const rows = [
      { name: "退職テストA", store: "堀江院2nd", fankuruCount: 1 },
      { name: "同名テスト", store: "堀江院", fankuruCount: 0 },
    ];
    expect(hideRetiredSurveyOnlyRows(rows)).toEqual([]);
  });
  it("退職月がある退職者も外す（期間を問わない）", () => {
    expect(hideRetiredSurveyOnlyRows([{ name: "退職テストB", store: "堀江院2nd" }, { name: "退職テストC", store: "福島院" }])).toEqual([]);
  });
  it("名簿外の退職者（姪浜院 藤田）も外す", () => {
    expect(hideRetiredSurveyOnlyRows([{ name: "藤田", store: "姪浜院" }])).toEqual([]);
  });
  it("在籍者は残す（同じ呼び名の別店舗の在籍者も）", () => {
    const rows = [
      { name: "同名テスト", store: "福島院" },
      { name: "在籍テストA", store: "高槻院" },
      { name: "在籍テストB", store: "堀江院2nd" },
      { name: "在籍テストC", store: "堀江院2nd" },
    ];
    expect(hideRetiredSurveyOnlyRows(rows)).toEqual(rows);
  });
  it("名簿の在籍者は全員残る", () => {
    const active = MASTER.filter((s) => s.status === "active").map((s) => ({ name: s.displayName || s.name, store: s.store }));
    expect(hideRetiredSurveyOnlyRows(active)).toEqual(active);
  });
});
