import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseStoreOfficialCsv } from "../client/src/hooks/useSalonBoardData";
import { SALON_ITEM_IDS, counselingFigures, foldStore, grand, monthKey, officialRows, parseCsv, rowCount, sumColumn } from "../scripts/verify/independentSalon";
import { VERIFY_ROW_IDS } from "../scripts/verify/items";

const OFFICIAL = [
  "店舗,年月,純売上,技術,店販,オプション,総売上,割引,客単価,総客数,新規,再来",
  "monet 堀江院,2026/11,1000,700,200,50,950,-50,100,10,3,7",
  "堀江院2nd,2026-11,500,400,100,0,500,0,50,10,4,6",
].join("\n");

describe("サロンボードの別計算", () => {
  it("画面のロジックを import せず、本番の照合にも入らない", () => {
    const src = readFileSync("scripts/verify/independentSalon.ts", "utf8");
    expect(src).not.toMatch(/from ["']@\//);
    expect(readFileSync("scripts/verify/evaluate.ts", "utf8")).not.toContain("independentSalon");
    expect(VERIFY_ROW_IDS).toHaveLength(99);
    expect(SALON_ITEM_IDS).toEqual(["H2","H3","H4","H5","HC1","HC2","HC3","HC4","SD1","SD2","SD3","D7","CO1","CO2","COs1","COs2"]);
  });

  it("公式の店舗月次は、画面の読み取りと同じ合計になる", () => {
    const table = parseCsv(OFFICIAL);
    const sales = sumColumn(table, "店舗", "年月", "純売上");
    expect(foldStore("monet 堀江院")).toBe("堀江院");
    expect(monthKey("2026/11")).toBe("2026-11");
    expect(grand(sales)).toBe(1500);
    const screen = parseStoreOfficialCsv(OFFICIAL);
    expect(screen.reduce((s, r) => s + r.totalSales, 0)).toBe(grand(sales));
    expect(officialRows(table)[0].unit).toBe(100);
    expect(counselingFigures([["year_month","q_key","opt_key","count","pct","base"],["2026-11","gender","female","3","50","6"],["2026-11","age","a20s","2","30","6"]])).toEqual({
      respondents: 3,
      options: [{ key: "age|a20s", count: 2 }, { key: "gender|female", count: 3 }],
    });
    expect(screen.reduce((s, r) => s + (r.discount ?? 0), 0)).toBe(grand(sumColumn(table, "店舗", "年月", "割引", true)));
    expect(rowCount(table)).toBe(2);
  });
});
