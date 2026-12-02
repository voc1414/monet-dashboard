/**
 * サロンボード売上シート 1nR36 を匿名 CSV で読み、画面の関数を使わずに合計する。
 * 人の名前は読んでも返さない。run.ts / evaluate.ts からは呼ばない。
 */

import { STORE_MASTER } from "../../client/src/data/storeMaster";

const SHEET_ID = "1nR36MMsbtAT8f2ccYLBTZjZ4ESin9odmgWN2xP3oVSE";

const STORE_KEYWORDS: { keyword: string; storeName: string }[] = [
  { keyword: "堀江院 2nd", storeName: "堀江院2nd" },
  { keyword: "堀江院2nd", storeName: "堀江院2nd" },
  { keyword: "堀江院", storeName: "堀江院" },
  { keyword: "福島院", storeName: "福島院" },
  { keyword: "高槻院", storeName: "高槻院" },
  { keyword: "福岡姪浜院", storeName: "姪浜院" },
  { keyword: "姪浜院", storeName: "姪浜院" },
  { keyword: "土橋院", storeName: "土橋院" },
  { keyword: "広島楽々園院", storeName: "楽々園院" },
  { keyword: "楽々園院", storeName: "楽々園院" },
  { keyword: "岡山下伊福院", storeName: "下伊福院" },
  { keyword: "下伊福院", storeName: "下伊福院" },
  { keyword: "岡本院", storeName: "岡本院" },
];

/** 画面が store_official / daily_new / counseling から出している公式項目。 */
export const SALON_ITEM_IDS = [
  "H2","H3","H4","H5","HC1","HC2","HC3","HC4","SD1","SD2","SD3","D7","CO1","CO2","COs1","COs2",
] as const;

export type OfficialRow = {
  store: string;
  month: string;
  sales: number;
  tech: number;
  retail: number;
  customers: number;
  fresh: number;
  unit: number;
};

export type Cell = { store: string; month: string; value: number };

function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') { current += '"'; i++; } else inQuotes = false;
      } else current += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ",") { result.push(current); current = ""; }
    else if (ch !== "\r") current += ch;
  }
  result.push(current);
  return result;
}

export function parseCsv(text: string): string[][] {
  return text.split("\n").filter((l) => l.trim() !== "").map(parseCSVLine);
}

function num(v: string): number {
  const n = parseFloat(String(v ?? "").replace(/[",\s¥]/g, ""));
  return Number.isNaN(n) ? 0 : n;
}

function compact(s: string): string {
  return (s || "").replace(/[\s　]/g, "");
}

export function foldStore(raw: string): string {
  const s = (raw || "").trim();
  for (const { keyword, storeName } of STORE_KEYWORDS) {
    if (s.indexOf(keyword) >= 0) return storeName;
  }
  const c = compact(s);
  const full = STORE_MASTER.map((st) => ({ key: compact(st.name), name: st.name })).sort((a, b) => b.key.length - a.key.length);
  for (const st of full) if (c.includes(st.key)) return st.name;
  const stem = STORE_MASTER
    .map((st) => ({ key: compact(st.name).replace(/院/, ""), name: st.name }))
    .filter((st) => st.key.length >= 2)
    .sort((a, b) => b.key.length - a.key.length);
  for (const st of stem) if (c.includes(st.key)) return st.name;
  return s;
}

export function monthKey(raw: string): string {
  return (raw || "").trim().replace(/\//g, "-").slice(0, 7);
}

export function sumColumn(table: string[][], storeHeader: string, monthHeader: string, valueHeader: string, abs = false): Cell[] {
  if (table.length < 2) return [];
  const header = table[0];
  const si = header.indexOf(storeHeader);
  const mi = header.indexOf(monthHeader);
  const vi = header.indexOf(valueHeader);
  if (si < 0 || vi < 0) return [];
  const map = new Map<string, number>();
  for (const row of table.slice(1)) {
    const store = foldStore(row[si] ?? "");
    const month = mi >= 0 ? monthKey(row[mi] ?? "") : "";
    if (!store) continue;
    const value = abs ? Math.abs(num(row[vi] ?? "")) : num(row[vi] ?? "");
    const key = `${store}|${month}`;
    map.set(key, (map.get(key) ?? 0) + value);
  }
  return [...map.entries()].map(([key, value]) => {
    const [store, month] = key.split("|");
    return { store, month, value };
  });
}

export function rowCount(table: string[][]): number {
  return Math.max(0, table.length - 1);
}

export async function fetchSheet(sheet: string, fetchImpl: typeof fetch = fetch): Promise<string> {
  const url = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(sheet)}`;
  const res = await fetchImpl(url);
  if (!res.ok) throw new Error(`salon-sheet ${res.status}`);
  return res.text();
}

export function grand(cells: Cell[]): number {
  return cells.reduce((s, c) => s + c.value, 0);
}

/** store_official の1行。客単価は列が0のときだけ 純売上÷総客数（画面と同じ）。 */
export function officialRows(table: string[][]): OfficialRow[] {
  if (table.length < 2) return [];
  const header = table[0];
  const at = (name: string) => header.indexOf(name);
  const si = at("店舗");
  const mi = at("年月");
  const out: OfficialRow[] = [];
  for (const row of table.slice(1)) {
    if (row.length < 12) continue;
    const store = foldStore(row[si] ?? "");
    const month = monthKey(row[mi] ?? "");
    if (!store || !month) continue;
    const sales = num(row[at("純売上")] ?? "");
    const customers = num(row[at("総客数")] ?? "");
    const unitCol = num(row[at("客単価")] ?? "");
    out.push({
      store,
      month,
      sales,
      tech: num(row[at("技術")] ?? ""),
      retail: num(row[at("店販")] ?? ""),
      customers,
      fresh: num(row[at("新規")] ?? ""),
      unit: unitCol || (customers > 0 ? Math.round(sales / customers) : 0),
    });
  }
  return out;
}

export function overallUnit(rows: OfficialRow[]): number {
  const sales = rows.reduce((s, r) => s + r.sales, 0);
  const customers = rows.reduce((s, r) => s + r.customers, 0);
  return customers > 0 ? Math.round(sales / customers) : 0;
}

export function dailyNewCounts(table: string[][]): Cell[] {
  if (table.length < 2) return [];
  const header = table[0];
  const si = header.indexOf("店舗");
  const di = header.indexOf("日付");
  const vi = header.indexOf("新規");
  if (si < 0 || di < 0 || vi < 0) return [];
  const map = new Map<string, number>();
  for (const row of table.slice(1)) {
    const store = foldStore(row[si] ?? "");
    const day = (row[di] ?? "").trim().replace(/\//g, "-").slice(0, 10);
    if (!store || !day) continue;
    const key = `${store}|${day}`;
    map.set(key, (map.get(key) ?? 0) + num(row[vi] ?? ""));
  }
  return [...map.entries()].map(([key, value]) => {
    const [store, month] = key.split("|");
    return { store, month, value };
  });
}

/** 回答者数は性別の件数合計。分類ごとの件数は設問×選択肢。 */
export function counselingFigures(table: string[][]): { respondents: number; options: { key: string; count: number }[] } {
  if (table.length < 2) return { respondents: 0, options: [] };
  const header = table[0];
  const q = header.indexOf("q_key");
  const o = header.indexOf("opt_key");
  const c = header.indexOf("count");
  const map = new Map<string, number>();
  let respondents = 0;
  for (const row of table.slice(1)) {
    const qKey = (row[q] ?? "").trim();
    const opt = (row[o] ?? "").trim();
    if (!qKey || !opt) continue;
    const count = num(row[c] ?? "");
    if (qKey === "gender") respondents += count;
    const key = `${qKey}|${opt}`;
    map.set(key, (map.get(key) ?? 0) + count);
  }
  return {
    respondents,
    options: [...map.entries()].map(([key, count]) => ({ key, count })).sort((a, b) => a.key.localeCompare(b.key)),
  };
}
