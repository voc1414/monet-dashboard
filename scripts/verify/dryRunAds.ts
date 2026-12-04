/**
 * 広告シートを匿名で読み、別計算の項目を出す。本番からは呼ばない。
 * 店名・人の名前は出さない。
 */
import { STORE_MASTER } from "../../client/src/data/storeMaster";
import { campaignTotalsInRange, getCampaignType, getLmessageData, kyujinOtherTotal, missingDatesInSpan, type LmsgRow, type MonetRow } from "../../client/src/hooks/useAdsData";
import { adsNumbers, adsTotals, fetchAdsCsv, toYmd } from "./independentAds";

async function main(): Promise<void> {
const regions = STORE_MASTER.map((s) => s.area.replace(/エリア$/, ""));
const [monet, lm, meta] = await Promise.all([
  fetchAdsCsv("monet"),
  fetchAdsCsv("lmessage"),
  fetchAdsCsv("adset_meta"),
]);
const totals = adsTotals(monet, lm, meta, regions);
const numbers = adsNumbers(totals);
const header = monet[0] ?? [];
const idx = (n: string) => header.indexOf(n);
const monetRows: MonetRow[] = monet.slice(1).map((r) => ({
  date: toYmd(r[idx("日付")] ?? ""),
  kubun: r[idx("区分")] ?? "",
  region: r[idx("地域")] ?? "",
  tenpo: r[idx("店舗")] ?? "",
  camp: r[idx("キャンペーン名")] ?? "",
  adset: r[idx("広告セット名")] ?? "",
  spend: Number(String(r[idx("消化額")] ?? "").replace(/,/g, "")) || 0,
  lead: Number(String(r[idx("リード数")] ?? "").replace(/,/g, "")) || 0,
  freq: Number(r[idx("フリークエンシー")] ?? "") || 0,
  impr: Number(String(r[idx("インプレッション")] ?? "").replace(/,/g, "")) || 0,
  click: Number(String(r[idx("クリック")] ?? "").replace(/,/g, "")) || 0,
}));
const lh = lm[0] ?? [];
const li = (n: string) => lh.indexOf(n);
const lmRows: LmsgRow[] = lm.slice(1).map((r) => ({
  date: toYmd(r[li("取得日")] ?? ""),
  botId: r[li("ボットID")] ?? "",
  botName: r[li("ボット名")] ?? "",
  category: r[li("区分")] ?? "",
  tagId: r[li("タグID")] ?? "",
  tagName: r[li("タグ名")] ?? "",
  count: Number(String(r[li("友だち数")] ?? "").replace(/,/g, "")) || 0,
}));
const since = `${totals.month}-01`;
const until = totals.latestDate.startsWith(totals.month) ? totals.latestDate : since;
const monthRows = monetRows.filter((r) => r.date.startsWith(totals.month));
const screen = campaignTotalsInRange(monthRows, since, until);
const extra = { s: { impr: 0, click: 0, freq: 0 }, k: { impr: 0, click: 0, freq: 0 } };
for (const row of monthRows) {
  const kind = getCampaignType(row.camp);
  const t = kind === "集客" ? extra.s : kind === "求人" ? extra.k : null;
  if (!t) continue;
  t.impr += row.impr;
  t.click += row.click;
  t.freq += row.freq * row.impr;
}
const line = getLmessageData(lmRows, since, until);
const shuLine = Object.values(line.byStoreShort).reduce((s, n) => s + n, 0);
const kyuLine = Object.values(line.byRegion).reduce((s, n) => s + n, 0);
const ratio = (n: number, d: number) => (d > 0 ? n / d : 0);
let shuBudget = 0;
let kyuBudget = 0;
const mh = meta[0] ?? [];
const nameAt = mh.indexOf("広告セット名");
const budgetAt = mh.indexOf("1日予算");
for (const r of meta.slice(1)) {
  const kind = getCampaignType(r[nameAt] ?? "");
  const budget = Number(String(r[budgetAt] ?? "").replace(/,/g, "")) || 0;
  if (kind === "集客") shuBudget += budget;
  else if (kind === "求人") kyuBudget += budget;
}
const current: Record<string, number> = {
  A1: shuBudget,
  AK1: kyuBudget,
  A2: screen.shukyaku.spend,
  A6: screen.shukyaku.lead,
  AK2: screen.kyujin.spend,
  AK5: screen.kyujin.lead,
  A4: shuLine,
  AK3: kyuLine,
  A5: ratio(screen.shukyaku.spend, shuLine),
  AK4: ratio(screen.kyujin.spend, kyuLine),
  A10: ratio(screen.shukyaku.spend, screen.shukyaku.lead),
  AK6: ratio(screen.kyujin.spend, screen.kyujin.lead),
  A11: ratio(extra.s.click, extra.s.impr),
  AK7: ratio(extra.k.click, extra.k.impr),
  A12: ratio(screen.shukyaku.spend, extra.s.click),
  AK8: ratio(screen.kyujin.spend, extra.k.click),
  A13: ratio(extra.s.freq, extra.s.impr),
  AK9: ratio(extra.k.freq, extra.k.impr),
  AF1: totals.latestDate === monetRows.reduce((m, r) => (r.date > m ? r.date : m), "") ? 1 : 0,
  AF3: missingDatesInSpan(monetRows.map((r) => r.date), since, until).length,
  AF3b: kyujinOtherTotal(line.kyujinOther),
};
const ids = Object.keys(numbers).filter((id) => id !== "AF3" && id !== "AF3b");
const mismatches = ids
  .filter((id) => Math.abs((numbers[id] ?? 0) - (current[id] ?? 0)) > 1e-6)
  .map((id) => ({ id, store: "", month: totals.month, count: 1 }));
const edgeBad = Math.abs((numbers.AF3 ?? 0) - (current.AF3 ?? 0)) > 1e-6;
const otherBad = Math.abs((numbers.AF3b ?? 0) - (current.AF3b ?? 0)) > 1e-6;
if (edgeBad) mismatches.push({ id: "AF3", store: "", month: totals.month, count: 1 });
if (otherBad) mismatches.push({ id: "AF3", store: "", month: totals.month, count: 1 });
const items = [
  ...ids.map((id) => ({ id, match: mismatches.some((m) => m.id === id) ? "0/1" : "1/1" })),
  { id: "AF3", part: "missing-days", match: edgeBad ? "0/1" : "1/1" },
  { id: "AF3", part: "other", match: otherBad ? "0/1" : "1/1" },
];
console.log(JSON.stringify({ month: totals.month, items, mismatches }, null, 2));
}

main().catch((error: unknown) => {
  console.log(error instanceof Error ? error.name : "ads-dry-run-failed");
  process.exit(1);
});
