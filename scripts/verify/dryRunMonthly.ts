/**
 * 月末報告書を匿名で読み、数字の合計だけを画面の列解決と比べる。名前は出さない。
 */
import { isTestName } from "../../client/src/lib/testDataFilter";
import { resolveReportColumns, cellOf } from "../../client/src/lib/reportColumns";
import { getReportMonth } from "../../client/src/hooks/useMonthlyReport";
import { fetchMonthlyCsv, monthlyTotals, parseReportCsv } from "./independentMonthly";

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

async function main(): Promise<void> {
  const text = await fetchMonthlyCsv();
  const table = parseReportCsv(text);
  const mine = monthlyTotals(table);
  const columns = resolveReportColumns(table[0] ?? []);
  let tech = 0;
  let retail = 0;
  let fresh = 0;
  let again = 0;
  let next = 0;
  let rows = 0;
  const groups = new Set<string>();
  for (const row of table.slice(1)) {
    const date = (cellOf(row, columns.index, "answerDate").match(/(\d{4}-\d{2}-\d{2})/)?.[1]) ?? "";
    if (!date || date < "2026-04-01") continue;
    if (isTestName(cellOf(row, columns.index, "name")) || isTestName(cellOf(row, columns.index, "systemName"))) continue;
    rows += 1;
    tech += money(cellOf(row, columns.index, "techSales"));
    retail += money(cellOf(row, columns.index, "retailSales"));
    fresh += money(cellOf(row, columns.index, "newCustomers"));
    again += money(cellOf(row, columns.index, "returnCustomers"));
    next += money(cellOf(row, columns.index, "nextReservation"));
    const month = getReportMonth(cellOf(row, columns.index, "answerDate"));
    const store = cellOf(row, columns.index, "store").trim();
    if (store && month) groups.add(`${store}|${month}`);
  }
  const pairs = [
    ["M1", mine.tech, tech],
    ["M2", mine.retail, retail],
    ["M3", mine.fresh, fresh],
    ["M4", mine.again, again],
    ["M5", mine.next, next],
    ["M6", mine.rows, rows],
    ["M7", mine.storeMonths, groups.size],
  ] as const;
  const mismatches = pairs.filter((p) => p[1] !== p[2]).map((p) => ({ id: p[0], store: "", month: "", count: 1 }));
  console.log(JSON.stringify({
    items: pairs.map((p) => ({ id: p[0], match: p[1] === p[2] ? "1/1" : "0/1" })),
    mismatches,
    skipped: ["N1", "N2", "N3"],
  }, null, 2));
}

main().catch(() => {
  console.log("monthly-dry-run-failed");
  process.exit(1);
});
