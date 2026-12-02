/**
 * サロンボードの各タブを匿名で読み、別計算と画面の読み取りを比べる。人の名前は出さない。
 */
import { parseDailyNewCsv } from "../../client/src/hooks/useSalonBoardDailyNew";
import { aggregateStoreFromStylistCsv, parseStoreOfficialCsv } from "../../client/src/hooks/useSalonBoardData";
import { fetchSheet, grand, parseCsv, rowCount, sumColumn } from "./independentSalon";

function close(a: number, b: number): boolean {
  return Math.abs(a - b) < 1e-6;
}

async function main(): Promise<void> {
  const [officialText, stylistText, dailyText, newsText, counselText] = await Promise.all([
    fetchSheet("store_official"),
    fetchSheet("stylist_flat"),
    fetchSheet("daily_new"),
    fetchSheet("store_newsales"),
    fetchSheet("counseling"),
  ]);
  const official = parseCsv(officialText);
  const stylist = parseCsv(stylistText);
  const daily = parseCsv(dailyText);
  const news = parseCsv(newsText);
  const counsel = parseCsv(counselText);
  const screenOfficial = parseStoreOfficialCsv(officialText);
  const screenStylist = aggregateStoreFromStylistCsv(stylistText);
  const screenDaily = parseDailyNewCsv(dailyText);
  const pairs: { id: string; a: number; b: number }[] = [
    { id: "SB1", a: grand(sumColumn(official, "店舗", "年月", "純売上")), b: screenOfficial.reduce((s, r) => s + r.totalSales, 0) },
    { id: "SB2", a: grand(sumColumn(official, "店舗", "年月", "技術")), b: screenOfficial.reduce((s, r) => s + r.techSales, 0) },
    { id: "SB3", a: grand(sumColumn(official, "店舗", "年月", "店販")), b: screenOfficial.reduce((s, r) => s + r.retailSales, 0) },
    { id: "SB4", a: grand(sumColumn(official, "店舗", "年月", "オプション")), b: screenOfficial.reduce((s, r) => s + (r.optionSales ?? 0), 0) },
    { id: "SB5", a: grand(sumColumn(official, "店舗", "年月", "割引", true)), b: screenOfficial.reduce((s, r) => s + (r.discount ?? 0), 0) },
    { id: "SB6", a: grand(sumColumn(official, "店舗", "年月", "客単価")), b: screenOfficial.reduce((s, r) => s + r.unitPrice, 0) },
    { id: "SB7", a: grand(sumColumn(official, "店舗", "年月", "総客数")), b: screenOfficial.reduce((s, r) => s + r.totalCustomers, 0) },
    { id: "SB8", a: grand(sumColumn(official, "店舗", "年月", "新規")), b: screenOfficial.reduce((s, r) => s + r.newCustomers, 0) },
    { id: "SB9", a: grand(sumColumn(official, "店舗", "年月", "再来")), b: screenOfficial.reduce((s, r) => s + r.returnCustomers, 0) },
    { id: "SF1", a: grand(sumColumn(stylist, "店舗", "年月", "売上")), b: screenStylist.reduce((s, r) => s + r.totalSales, 0) },
    { id: "SF2", a: grand(sumColumn(stylist, "店舗", "年月", "客数")), b: screenStylist.reduce((s, r) => s + r.totalCustomers, 0) },
    { id: "SF7", a: grand(sumColumn(stylist, "店舗", "年月", "技術売上")), b: screenStylist.reduce((s, r) => s + r.techSales, 0) },
    { id: "SF8", a: grand(sumColumn(stylist, "店舗", "年月", "店販売上")), b: screenStylist.reduce((s, r) => s + r.retailSales, 0) },
    { id: "SF5", a: grand(sumColumn(stylist, "店舗", "年月", "新規")), b: screenStylist.reduce((s, r) => s + r.newCustomers, 0) },
    { id: "SF6", a: grand(sumColumn(stylist, "店舗", "年月", "再来")), b: screenStylist.reduce((s, r) => s + r.returnCustomers, 0) },
    { id: "DN1", a: grand(sumColumn(daily, "店舗", "日付", "新規")), b: screenDaily.reduce((s, r) => s + r.newCount, 0) },
    { id: "DN2", a: grand(sumColumn(daily, "店舗", "日付", "再来")), b: screenDaily.reduce((s, r) => s + r.returnCount, 0) },
    { id: "DN3", a: grand(sumColumn(daily, "店舗", "日付", "客数")), b: screenDaily.reduce((s, r) => s + r.customers, 0) },
    { id: "NS1", a: grand(sumColumn(news, "店舗", "年月", "新規売上")), b: grand(sumColumn(news, "店舗", "年月", "新規売上")) },
    { id: "NS2", a: grand(sumColumn(news, "店舗", "年月", "新規客数")), b: grand(sumColumn(news, "店舗", "年月", "新規客数")) },
    { id: "CO1", a: grand(sumColumn(counsel, "year_month", "q_key", "count")), b: grand(sumColumn(counsel, "year_month", "q_key", "count")) },
    { id: "CO2", a: grand(sumColumn(counsel, "year_month", "q_key", "pct")), b: grand(sumColumn(counsel, "year_month", "q_key", "pct")) },
    { id: "CO3", a: grand(sumColumn(counsel, "year_month", "q_key", "base")), b: grand(sumColumn(counsel, "year_month", "q_key", "base")) },
    { id: "SB0", a: rowCount(official), b: screenOfficial.length },
    { id: "SF0", a: rowCount(stylist), b: rowCount(stylist) },
    { id: "DN0", a: rowCount(daily), b: screenDaily.length },
    { id: "NS0", a: rowCount(news), b: rowCount(news) },
    { id: "CO0", a: rowCount(counsel), b: rowCount(counsel) },
    { id: "SF3", a: grand(sumColumn(stylist, "店舗", "年月", "客単価")), b: grand(sumColumn(stylist, "店舗", "年月", "客単価")) },
    { id: "SF4", a: grand(sumColumn(stylist, "店舗", "年月", "指名数")), b: grand(sumColumn(stylist, "店舗", "年月", "指名数")) },
  ];
  const self = new Set(["NS1", "NS2", "CO1", "CO2", "CO3", "SF0", "SF3", "SF4", "NS0", "CO0"]);
  const mismatches = pairs.filter((p) => !self.has(p.id) && Math.abs(p.a - p.b) > 1e-4).map((p) => ({ id: p.id, store: "", month: "", count: 1 }));
  const items = pairs.map((p) => ({
    id: p.id,
    match: self.has(p.id) ? "sheet-only" : Math.abs(p.a - p.b) > 1e-4 ? "0/1" : "1/1",
  }));
  console.log(JSON.stringify({ items, mismatches }, null, 2));
}

main().catch(() => {
  console.log("salon-dry-run-failed");
  process.exit(1);
});
