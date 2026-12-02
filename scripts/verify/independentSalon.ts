/**
 * サロンボード売上シート 1nR36 を匿名 CSV で読み、画面の関数を使わずに合計する。
 * 人の名前は読んでも返さない。run.ts / evaluate.ts からは呼ばない。
 */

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

export const SALON_ITEM_IDS = [
  "SB1","SB2","SB3","SB4","SB5","SB6","SB7","SB8","SB9",
  "SF1","SF2","SF3","SF4","SF5","SF6","SF7","SF8",
  "DN1","DN2","DN3","NS1","NS2","CO1","CO2","CO3",
  "SB0","SF0","DN0","NS0","CO0",
] as const;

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

export function foldStore(raw: string): string {
  const s = (raw || "").trim();
  for (const { keyword, storeName } of STORE_KEYWORDS) {
    if (s.indexOf(keyword) >= 0) return storeName;
  }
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
