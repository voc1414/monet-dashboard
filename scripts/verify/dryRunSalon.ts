/**
 * サロンボードを匿名で読み、公式項目を画面の読み取りと比べる。人の名前は出さない。
 */
import { parseDailyNewCsv } from "../../client/src/hooks/useSalonBoardDailyNew";
import { parseStoreOfficialCsv } from "../../client/src/hooks/useSalonBoardData";
import { aggregateRows, parseCounselingCsv } from "../../client/src/hooks/useCounselingData";
import { counselingFigures, dailyNewCounts, fetchSheet, foldStore, officialRows, overallUnit, parseCsv } from "./independentSalon";

type Stat = { id: string; compared: number; matched: number; mismatched: number };

function close(a: number, b: number): boolean {
  return Math.abs(a - b) < 1e-6;
}

function pair(id: string, rows: { ok: boolean; store?: string; month?: string }[]): Stat & { bad: { store: string; month: string }[] } {
  const matched = rows.filter((r) => r.ok).length;
  return {
    id,
    compared: rows.length,
    matched,
    mismatched: rows.length - matched,
    bad: rows.filter((r) => !r.ok).map((r) => ({ store: r.store ?? "", month: r.month ?? "" })),
  };
}

async function main(): Promise<void> {
  const [officialText, dailyText, counselText] = await Promise.all([
    fetchSheet("store_official"),
    fetchSheet("daily_new"),
    fetchSheet("counseling"),
  ]);
  const mine = officialRows(parseCsv(officialText));
  const screen = parseStoreOfficialCsv(officialText).map((r) => ({
    store: foldStore(r.storeName),
    month: r.yearMonth,
    sales: r.totalSales,
    tech: r.techSales,
    retail: r.retailSales,
    customers: r.totalCustomers,
    fresh: r.newCustomers,
    unit: r.unitPrice,
  }));
  type Bag = { sales: number; tech: number; retail: number; customers: number; fresh: number; unit: number; n: number };
  const bag = () => ({ sales: 0, tech: 0, retail: 0, customers: 0, fresh: 0, unit: 0, n: 0 });
  const group = (rows: typeof mine) => {
    const map = new Map<string, Bag>();
    for (const r of rows) {
      const key = `${r.store}|${r.month}`;
      const cur = map.get(key) ?? bag();
      cur.sales += r.sales;
      cur.tech += r.tech;
      cur.retail += r.retail;
      cur.customers += r.customers;
      cur.fresh += r.fresh;
      cur.unit = r.unit;
      cur.n += 1;
      map.set(key, cur);
    }
    return map;
  };
  const left = group(mine);
  const right = group(screen);
  const keys = [...new Set([...left.keys(), ...right.keys()])];
  const same = (pick: (r: Bag) => number) => keys.map((key) => {
    const a = left.get(key) ?? bag();
    const b = right.get(key) ?? bag();
    const av = pick(a);
    const bv = pick(b);
    const ok = close(av, bv);
    return { ok, store: key.split("|")[0], month: key.split("|")[1] };
  });
  const sales = same((r) => r.sales);
  const customers = same((r) => r.customers);
  const unit = same((r) => r.unit);
  const screenUnit = screen.reduce((s, r) => s + r.sales, 0);
  const screenCustomers = screen.reduce((s, r) => s + r.customers, 0);
  const h5ok = overallUnit(mine) === (screenCustomers > 0 ? Math.round(screenUnit / screenCustomers) : 0);
  const dailyMine = dailyNewCounts(parseCsv(dailyText));
  const dailyScreen = new Map<string, number>();
  for (const r of parseDailyNewCsv(dailyText)) {
    const key = `${foldStore(r.store)}|${r.date}`;
    dailyScreen.set(key, (dailyScreen.get(key) ?? 0) + r.newCount);
  }
  const dailyKeys = new Set([...dailyMine.map((c) => `${c.store}|${c.month}`), ...dailyScreen.keys()]);
  const dailyRows = [...dailyKeys].map((key) => {
    const cell = dailyMine.find((c) => `${c.store}|${c.month}` === key);
    return { ok: close(cell?.value ?? 0, dailyScreen.get(key) ?? 0) };
  });
  const counsel = counselingFigures(parseCsv(counselText));
  const agg = aggregateRows(parseCounselingCsv(counselText), "all");
  const screenOpts = new Map<string, number>();
  for (const q of agg.questions) for (const o of q.options) screenOpts.set(`${q.key}|${o.key}`, o.count);
  const optKeys = new Set([...counsel.options.map((o) => o.key), ...screenOpts.keys()]);
  const optRows = [...optKeys].map((key) => ({
    ok: close(counsel.options.find((o) => o.key === key)?.count ?? 0, screenOpts.get(key) ?? 0),
  }));
  const items: Stat[] = [
    pair("H2", sales), pair("HC1", sales), pair("SD1", sales),
    pair("H3", same((r) => r.tech)),
    pair("H4", same((r) => r.retail)),
    pair("H5", [{ ok: h5ok }]),
    pair("HC2", customers), pair("SD2", customers),
    pair("HC3", unit), pair("SD3", unit),
    pair("HC4", same((r) => r.fresh)),
    pair("D7", dailyRows),
    pair("CO1", [{ ok: counsel.respondents === agg.totalRespondents }]),
    pair("COs1", [{ ok: counsel.respondents === agg.totalRespondents }]),
    pair("CO2", optRows),
    pair("COs2", optRows),
  ];
  const mismatches = items.flatMap((i) => i.bad.map((b) => ({ id: i.id, store: b.store, month: b.month, count: 1 })));
  console.log(JSON.stringify({
    items: items.map(({ id, compared, matched, mismatched }) => ({ id, compared, matched, mismatched })),
    mismatches,
  }, null, 2));
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : "salon-dry-run-failed");
  process.exit(1);
});
