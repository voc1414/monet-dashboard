import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { monthlyTotals, parseReportCsv, reservationRates, MONTHLY_ITEM_IDS } from "../scripts/verify/independentMonthly";
import { VERIFY_ROW_IDS } from "../scripts/verify/items";

describe("月末報告書の別計算", () => {
  it("名前の列は扱わず、本番の照合にも入らない", () => {
    const src = readFileSync("scripts/verify/independentMonthly.ts", "utf8");
    expect(src).not.toMatch(/from ["']@\//);
    expect(MONTHLY_ITEM_IDS).not.toContain("N1");
    expect(readFileSync("scripts/verify/evaluate.ts", "utf8")).not.toContain("independentMonthly");
    expect(VERIFY_ROW_IDS).toHaveLength(99);
    expect(MONTHLY_ITEM_IDS).toEqual(["HC5", "SD4", "SL2", "SDt6", "SDs2", "SDt14"]);
  });

  it("テスト回答と開始前を除いて数字だけ足す", () => {
    const csv = [
      "回答日時,氏名,システム表示名,所属店舗,先月の技術売上 [税込],先月の店販売上[税込],先月の新規客数,先月の再来顧客数,先月の次回予約取得数",
      "2026-03-15,A店,表示,堀江院,100,10,1,2,3",
      "2026-05-31,テスト,表示,堀江院,999,9,9,9,9",
      "2026-05-02,B店,表示,堀江院,406.100,20,4,5,6",
    ].join("\n");
    const got = monthlyTotals(parseReportCsv(csv));
    expect(got.rows).toBe(1);
    expect(got.tech).toBe(406100);
    expect(got.retail).toBe(20);
    expect(got.fresh).toBe(4);
    expect(got.again).toBe(5);
    expect(got.next).toBe(6);
    expect(got.storeMonths).toBe(1);
    const rates = reservationRates(parseReportCsv(csv));
    expect(rates.stores).toEqual([{ store: "堀江院", month: "2026-04", rate: 66.7, gap: 2 }]);
    expect(rates.people).toEqual([{ store: "堀江院", month: "2026-04", rate: 66.7, gap: 2 }]);
  });
});
