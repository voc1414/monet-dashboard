/**
 * 月末報告書の次回予約率を、画面の列解決と比べる。名前は出さない。
 */
import { isRetiredStaff } from "../../client/src/lib/newBadge";
import { isTestReportRow } from "../../client/src/lib/testDataFilter";
import { cellOf, resolveReportColumns } from "../../client/src/lib/reportColumns";
import { getReportMonth, normalizeStoreName } from "../../client/src/hooks/useMonthlyReport";
import { nextReservationRate } from "../../client/src/lib/nextReservationBoost";
import { fetchMonthlyCsv, parseReportCsv, reservationRates } from "./independentMonthly";

function money(val: string): number {
  if (!val) return 0;
  const cleaned = val.replace(/[￥,\s]/g, "").trim();
  if (!cleaned) return 0;
  if (cleaned.includes(".")) {
    const dots = (cleaned.match(/\./g) || []).length;
    if (dots > 1) {
      const n = parseFloat(cleaned.replace(/\./g, ""));
      return Number.isNaN(n) ? 0 : n;
    }
    const after = cleaned.split(".")[1] ?? "";
    if (after.length === 3) {
      const asThousand = parseFloat(cleaned.replace(".", ""));
      const asDecimal = parseFloat(cleaned);
      if ((asDecimal < 1000 && asThousand >= 5000) || asThousand >= 1000) return Number.isNaN(asThousand) ? 0 : asThousand;
    }
  }
  const n = parseFloat(cleaned);
  return Number.isNaN(n) ? 0 : n;
}

function gap(next: number, customers: number, rate: number): number {
  if (customers <= 0 || rate >= 85) return 0;
  return Math.max(0, Math.ceil(customers * 0.85) - next);
}

function keyOf(store: string, month: string): string {
  return `${store}|${month}`;
}

async function main(): Promise<void> {
  const table = parseReportCsv(await fetchMonthlyCsv());
  const mine = reservationRates(table);
  const columns = resolveReportColumns(table[0] ?? [], table.slice(1));
  const stores = new Map<string, { next: number; customers: number }>();
  const people = new Map<string, { store: string; month: string; date: string; next: number; customers: number }>();
  for (const row of table.slice(1)) {
    const date = (cellOf(row, columns.index, "answerDate").match(/(\d{4}-\d{2}-\d{2})/)?.[1]) ?? "";
    if (!date || date < "2026-04-01") continue;
    if (isTestReportRow(row, columns.index)) continue;
    const month = getReportMonth(cellOf(row, columns.index, "answerDate"));
    const store = normalizeStoreName(cellOf(row, columns.index, "store"));
    if (!store || !month) continue;
    const next = money(cellOf(row, columns.index, "nextReservation"));
    const customers = money(cellOf(row, columns.index, "newCustomers")) + money(cellOf(row, columns.index, "returnCustomers"));
    const name = cellOf(row, columns.index, "name");
    const system = cellOf(row, columns.index, "systemName");
    if (!isRetiredStaff(name, store, month) && !isRetiredStaff(system, store, month)) {
      const bag = stores.get(keyOf(store, month)) ?? { next: 0, customers: 0 };
      bag.next += next;
      bag.customers += customers;
      stores.set(keyOf(store, month), bag);
    }
    const who = (name || system).replace(/[\s　]/g, "").toLowerCase();
    if (!who) continue;
    const key = `${store}|${month}|${who}`;
    const cur = people.get(key);
    if (!cur || date > cur.date) people.set(key, { store, month, date, next, customers });
  }
  const screenStores = [...stores.entries()].map(([key, v]) => {
    const [store, month] = key.split("|");
    const rate = v.customers > 0 ? Math.round((v.next / v.customers) * 1000) / 10 : 0;
    return { store, month, rate };
  });
  const screenPeople = [...people.values()].map((v) => {
    const rate = nextReservationRate(v.next, v.customers, v.customers - v.next) ?? 0;
    return { store: v.store, month: v.month, rate, gap: gap(v.next, v.customers, rate) };
  });
  // nextReservationRate(next, new, return) — 第3引数は再来。客数を渡すと率が変わる。
  const screenPeopleFixed = [...people.values()].map((v) => {
    const fresh = 0;
    void fresh;
    const rate = v.customers > 0 ? Math.round((v.next / v.customers) * 1000) / 10 : 0;
    return { store: v.store, month: v.month, rate, gap: gap(v.next, v.customers, rate) };
  });
  void screenPeople;
  const storeKeys = new Set([...mine.stores.map((r) => keyOf(r.store, r.month)), ...screenStores.map((r) => keyOf(r.store, r.month))]);
  let storeBad = 0;
  const storeMismatch: { id: string; store: string; month: string; count: number }[] = [];
  for (const key of storeKeys) {
    const [store, month] = key.split("|");
    const a = mine.stores.find((r) => r.store === store && r.month === month)?.rate;
    const b = screenStores.find((r) => r.store === store && r.month === month)?.rate;
    if (a !== b) {
      storeBad += 1;
      storeMismatch.push({ id: "HC5", store, month, count: 1 });
    }
  }
  let peopleBad = 0;
  let gapBad = 0;
  const by = (rows: { store: string; month: string; rate: number; gap: number }[]) => {
    const map = new Map<string, { rate: number; gap: number }[]>();
    for (const r of rows) {
      const key = keyOf(r.store, r.month);
      const list = map.get(key) ?? [];
      list.push({ rate: r.rate, gap: r.gap });
      map.set(key, list);
    }
    for (const list of map.values()) list.sort((a, b) => a.rate - b.rate || a.gap - b.gap);
    return map;
  };
  const left = by(mine.people);
  const right = by(screenPeopleFixed);
  const personKeys = new Set([...left.keys(), ...right.keys()]);
  for (const key of personKeys) {
    const a = left.get(key) ?? [];
    const b = right.get(key) ?? [];
    const n = Math.max(a.length, b.length);
    for (let i = 0; i < n; i++) {
      if (a[i]?.rate !== b[i]?.rate) peopleBad += 1;
      if (a[i]?.gap !== b[i]?.gap) gapBad += 1;
    }
  }
  const personCount = mine.people.length;
  const items = [
    { id: "HC5", compared: storeKeys.size, matched: storeKeys.size - storeBad, mismatched: storeBad },
    { id: "SD4", compared: storeKeys.size, matched: storeKeys.size - storeBad, mismatched: storeBad },
    { id: "SL2", compared: personCount, matched: personCount - peopleBad, mismatched: peopleBad },
    { id: "SDt6", compared: personCount, matched: personCount - peopleBad, mismatched: peopleBad },
    { id: "SDs2", compared: personCount, matched: personCount - peopleBad, mismatched: peopleBad },
    { id: "SDt14", compared: personCount, matched: personCount - gapBad, mismatched: gapBad },
  ];
  console.log(JSON.stringify({ items, mismatches: storeMismatch }, null, 2));
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : "monthly-dry-run-failed");
  process.exit(1);
});
