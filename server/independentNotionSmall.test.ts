/**
 * T5・R12・R13・R14。フィクスチャに人の名前は置かない。
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { daysUntil, fillPercents, NOTION_ITEM_IDS, usedOpenDate } from "../scripts/verify/independentNotionSmall";
import { VERIFY_ROW_IDS } from "../scripts/verify/items";

describe("T5・R12・R13・R14（本番の照合には入れない）", () => {
  it("画面のロジックを import せず、本番の書き出しにも入らない", () => {
    const src = readFileSync("scripts/verify/independentNotionSmall.ts", "utf8");
    expect(src).not.toMatch(/from ["']@\//);
    expect(src).not.toMatch(/from ["'].*client\/src\/lib/);
    expect(readFileSync("scripts/verify/run.ts", "utf8")).not.toContain("independentNotionSmall");
    expect(readFileSync("scripts/verify/evaluate.ts", "utf8")).not.toContain("independentNotionSmall");
    expect(VERIFY_ROW_IDS).toHaveLength(99);
    expect(NOTION_ITEM_IDS).toEqual(["T5", "R12", "R13", "R14"]);
  });

  it("理想と在籍からそろい具合を出す", () => {
    const stores = [{ name: "東院", openedOn: "2026-01-01", seats: 4, idealStaff: null, idealPart: null }];
    const cells = [
      { store: "東院", hope: "", employment: "正社員", stage: "入社済", count: 2 },
      { store: "東院", hope: "", employment: "パート", stage: "仮入社", count: 1 },
      { store: "", hope: "", employment: "正社員", stage: "入社済", count: 9 },
    ];
    const got = fillPercents(cells, stores);
    expect(got).toHaveLength(1);
    // 理想 社員4・パート2。在籍社員2、採用予定パート1。あと 2+1。そろい (6-3)/6 = 50
    expect(got[0]).toEqual({ id: "R12", store: "東院", value: 50 });
  });

  it("月だけの開店日は1日で日数を数える", () => {
    expect(usedOpenDate("2026-12")).toBe("2026-12-01");
    expect(daysUntil("2026-12", "2026-12-01")).toBe(0);
    expect(daysUntil("2026-12-21", "2026-12-01")).toBe(20);
    expect(daysUntil(null, "2026-12-01")).toBeNull();
  });
});
