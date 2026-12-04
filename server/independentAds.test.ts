/**
 * 広告シートの別計算。AC1・AG1 は見ない。人の名前は扱わない。
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { STORE_MASTER } from "../client/src/data/storeMaster";
import { campaignTotalsInRange, getCampaignType, getLmessageData, kyujinOtherTotal, type LmsgRow, type MonetRow } from "../client/src/hooks/useAdsData";
import { ADS_ITEM_IDS, adsNumbers, adsTotals, campaignType, diffAds, type AdsTotals } from "../scripts/verify/independentAds";
import { VERIFY_ROW_IDS } from "../scripts/verify/items";

function totalsOf(monet: MonetRow[], lm: LmsgRow[], since: string, until: string): AdsTotals {
  const shu = { spend: 0, lead: 0, impr: 0, click: 0, freqWeighted: 0 };
  const kyu = { spend: 0, lead: 0, impr: 0, click: 0, freqWeighted: 0 };
  for (const row of monet) {
    if (row.date < since || row.date > until) continue;
    const kind = getCampaignType(row.camp);
    const t = kind === "集客" ? shu : kind === "求人" ? kyu : null;
    if (!t) continue;
    t.spend += row.spend;
    t.lead += row.lead;
    t.impr += row.impr;
    t.click += row.click;
    t.freqWeighted += row.freq * row.impr;
  }
  const line = getLmessageData(lm, since, until);
  const shuLine = Object.values(line.byStoreShort).reduce((s, n) => s + n, 0);
  const kyuLine = Object.values(line.byRegion).reduce((s, n) => s + n, 0);
  const ratio = (n: number, d: number) => (d > 0 ? n / d : 0);
  const screen = campaignTotalsInRange(monet, since, until);
  expect(shu.spend).toBe(screen.shukyaku.spend);
  expect(kyu.lead).toBe(screen.kyujin.lead);
  return {
    month: since.slice(0, 7),
    latestDate: until,
    missingEdges: line.window.missingEdges.length,
    shukyaku: { ...shu, line: shuLine, budget: 10 },
    kyujin: { ...kyu, line: kyuLine, budget: 20, other: kyujinOtherTotal(line.kyujinOther) },
  };
  void ratio;
}

describe("広告シートの別計算", () => {
  it("画面のロジックを import せず、AC1 と AG1 は見ない", () => {
    const src = readFileSync("scripts/verify/independentAds.ts", "utf8");
    expect(src).not.toMatch(/from ["']@\//);
    expect(ADS_ITEM_IDS).not.toContain("AC1");
    expect(ADS_ITEM_IDS).not.toContain("AG1");
    expect(readFileSync("scripts/verify/evaluate.ts", "utf8")).not.toContain("independentAds");
    expect(VERIFY_ROW_IDS).toHaveLength(99);
    expect(ADS_ITEM_IDS).toHaveLength(20);
    expect(ADS_ITEM_IDS).not.toContain("AF3b");
  });

  it("フィクスチャの合計が画面の集計と一致する", () => {
    const monet = [
      ["日付","事業","区分","キャンペーン名","広告セット名","地域","店舗","消化額","リード数","リード単価","フリークエンシー","インプレッション","クリック","CTR","CPC","備考"],
      ["2026-12-01","","直営","集客/モネ/大阪","","大阪","堀江院","100","2","","1.5","10","4","","",""],
      ["2026-12-02","","直営","モネ/大阪エリア/求人/直営","","大阪","","50","1","","2","20","5","","",""],
    ];
    const lm = [
      ["取得日","ボットID","ボット名","区分","タグID","タグ名","友だち数"],
      ["2026-11-30","b","bot","集客","1","堀江院流入","10"],
      ["2026-12-02","b","bot","集客","1","堀江院流入","13"],
      ["2026-11-30","b","bot","求人","2","大阪流入","4"],
      ["2026-12-02","b","bot","求人","2","大阪流入","6"],
      ["2026-12-02","b","bot","求人","3","_ping","9"],
    ];
    const meta = [
      ["広告セット名","1日予算","最終変更日","取得日時"],
      ["集客セット","1000","",""],
      ["求人セット","2000","",""],
    ];
    const regions = STORE_MASTER.map((s) => s.area.replace(/エリア$/, ""));
    const got = adsTotals(monet, lm, meta, regions);
    const monetRows = [
      { date: "2026-12-01", kubun: "", region: "大阪", tenpo: "堀江院", camp: "集客/モネ/大阪", adset: "", spend: 100, lead: 2, freq: 1.5, impr: 10, click: 4 },
      { date: "2026-12-02", kubun: "", region: "大阪", tenpo: "", camp: "モネ/大阪エリア/求人/直営", adset: "", spend: 50, lead: 1, freq: 2, impr: 20, click: 5 },
    ];
    const lmRows = [
      { date: "2026-11-30", botId: "b", botName: "bot", category: "集客", tagId: "1", tagName: "堀江院流入", count: 10 },
      { date: "2026-12-02", botId: "b", botName: "bot", category: "集客", tagId: "1", tagName: "堀江院流入", count: 13 },
      { date: "2026-11-30", botId: "b", botName: "bot", category: "求人", tagId: "2", tagName: "大阪流入", count: 4 },
      { date: "2026-12-02", botId: "b", botName: "bot", category: "求人", tagId: "2", tagName: "大阪流入", count: 6 },
      { date: "2026-12-02", botId: "b", botName: "bot", category: "求人", tagId: "3", tagName: "_ping", count: 9 },
    ];
    const screen = totalsOf(monetRows, lmRows, "2026-12-01", "2026-12-02");
    expect(got.shukyaku.spend).toBe(screen.shukyaku.spend);
    expect(got.kyujin.lead).toBe(screen.kyujin.lead);
    expect(got.shukyaku.line).toBe(screen.shukyaku.line);
    expect(got.kyujin.line).toBe(screen.kyujin.line);
    expect(got.kyujin.other).toBe(0);
    expect(campaignType("集客/x")).toBe(getCampaignType("集客/x"));
    const numbers = adsNumbers(got);
    expect(diffAds(numbers, numbers, got.month)).toEqual([]);
    expect(numbers.A2).toBe(100);
    expect(numbers.AK2).toBe(50);
    expect(numbers.A4).toBe(3);
    expect(numbers.AK3).toBe(2);
  });
});
