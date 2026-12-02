/**
 * 月末報告書シート 1DXAa の数字だけを、画面の関数を使わずに合計する。
 * 氏名・表示名は除外判定にだけ使い、戻り値にもログにも残さない。
 * N1・N2・N3（名前の項目）は扱わない。run.ts からは呼ばない。
 */
import { STAFF_MASTER } from "../../client/src/data/staffMaster";
import { STORE_MASTER } from "../../client/src/data/storeMaster";

const URL = "https://docs.google.com/spreadsheets/d/1DXAaFk0aLDZwXq28krOcrDSiTOwd6BeTzV-xFXbLuKI/export?format=csv&gid=505478524";
const START = "2026-04-01";
const TEST_NAMES = new Set(["テスト", "test", "てすと", "ﾃｽﾄ", "テストテスト"]);

export const MONTHLY_ITEM_IDS = ["HC5", "SD4", "SL2", "SDt6", "SDs2", "SDt14"] as const;

const STORE_FALLBACK: Record<string, string> = {
  "大阪堀江院": "堀江院", "堀江院": "堀江院", "大阪堀江院2nd": "堀江院2nd", "堀江院2nd": "堀江院2nd",
  "大阪福島院": "福島院", "福島院": "福島院", "高槻院": "高槻院", "大阪高槻院": "高槻院",
  "福岡姪浜院": "姪浜院", "姪浜院": "姪浜院", "広島楽々園院": "楽々園院", "楽々園院": "楽々園院",
  "広島土橋院": "土橋院", "土橋院": "土橋院", "岡山下伊福院": "下伊福院", "下伊福院": "下伊福院",
  "兵庫岡本院": "岡本院", "岡本院": "岡本院",
};

function foldStore(raw: string): string {
  const s = raw.trim();
  if (STORE_FALLBACK[s]) return STORE_FALLBACK[s];
  const c = s.replace(/[\s　]/g, "");
  const full = STORE_MASTER.map((st) => ({ key: st.name.replace(/[\s　]/g, ""), name: st.name })).sort((a, b) => b.key.length - a.key.length);
  for (const st of full) if (c.includes(st.key)) return st.name;
  return s;
}

function nameKey(value: string): string {
  return value.replace(/[\s　]/g, "").toLowerCase();
}

function isRetired(name: string, store: string, month: string): boolean {
  const key = nameKey(name);
  if (!key) return false;
  for (const s of STAFF_MASTER) {
    if (s.store !== store) continue;
    if (nameKey(s.name) !== key && nameKey(s.displayName) !== key) continue;
    if (s.status !== "retired") return false;
    return s.retiredMonth ? month >= s.retiredMonth : true;
  }
  return false;
}

export type RateRow = { store: string; month: string; rate: number; gap: number };

function rateOf(next: number, customers: number): number {
  return customers > 0 ? Math.round((next / customers) * 1000) / 10 : 0;
}

function gapOf(next: number, customers: number, rate: number): number {
  if (customers <= 0 || rate >= 85) return 0;
  return Math.max(0, Math.ceil(customers * 0.85) - next);
}

export type MonthlyTotals = {
  tech: number;
  retail: number;
  fresh: number;
  again: number;
  next: number;
  rows: number;
  storeMonths: number;
};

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

function col(header: string[], part: string): number {
  const key = part.normalize("NFKC").toLowerCase().replace(/[\s　]/g, "");
  return header.findIndex((h) => h.normalize("NFKC").toLowerCase().replace(/[\s　]/g, "").includes(key));
}

function parseNumber(val: string): number {
  if (!val) return 0;
  const cleaned = val.replace(/[￥,\s]/g, "").trim();
  if (!cleaned) return 0;
  if (cleaned.includes(".")) {
    const dotCount = (cleaned.match(/\./g) || []).length;
    if (dotCount > 1) {
      const n = parseFloat(cleaned.replace(/\./g, ""));
      return Number.isNaN(n) ? 0 : n;
    }
    const parts = cleaned.split(".");
    const after = parts[1] ?? "";
    if (after.length === 3) {
      const asThousand = parseFloat(cleaned.replace(".", ""));
      const asDecimal = parseFloat(cleaned);
      if ((asDecimal < 1000 && asThousand >= 5000) || asThousand >= 1000) return Number.isNaN(asThousand) ? 0 : asThousand;
    }
  }
  const n = parseFloat(cleaned);
  return Number.isNaN(n) ? 0 : n;
}

function reportMonth(answer: string): string {
  const m = answer.trim().match(/(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return "";
  const year = Number(m[1]);
  const month = Number(m[2]);
  const d = new Date(year, month - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function isTest(value: string): boolean {
  const norm = value.replace(/[\s　]/g, "").toLowerCase();
  return TEST_NAMES.has(norm);
}

function nicknameColumn(header: string[], rows: string[][]): number {
  const named = col(header, "ニックネーム");
  if (named >= 0) return named;
  let best = -1;
  let bestScore = 0;
  for (let c = 0; c < header.length; c++) {
    if (header[c]?.normalize("NFKC").replace(/[\s　]/g, "")) continue;
    let score = 0;
    for (const row of rows) {
      const s = (row[c] ?? "").trim();
      if (!s || /^https?:\/\//i.test(s) || /[\r\n]/.test(s) || s.length > 20) continue;
      score += 1;
    }
    if (score >= 3 && score > bestScore) {
      best = c;
      bestScore = score;
    }
  }
  return best;
}

export function monthlyTotals(table: string[][]): MonthlyTotals {
  const header = table[0] ?? [];
  const iDate = col(header, "回答日時");
  const iStore = col(header, "所属店舗");
  const iName = col(header, "氏名");
  const iSystem = col(header, "システム表示名");
  const iNick = nicknameColumn(header, table.slice(1));
  const iTech = col(header, "技術売上");
  const iRetail = col(header, "店販売上");
  const iNew = col(header, "新規客数");
  const iReturn = col(header, "再来");
  const iNext = col(header, "次回予約");
  const out = { tech: 0, retail: 0, fresh: 0, again: 0, next: 0, rows: 0, storeMonths: 0 };
  const groups = new Set<string>();
  for (const row of table.slice(1)) {
    const date = (row[iDate] ?? "").match(/(\d{4}-\d{2}-\d{2})/)?.[1] ?? "";
    if (!date || date < START) continue;
    const nick = iNick >= 0 ? (row[iNick] ?? "") : "";
    if (isTest(row[iName] ?? "") || isTest(row[iSystem] ?? "") || isTest(nick)) continue;
    const month = reportMonth(row[iDate] ?? "");
    const store = (row[iStore] ?? "").trim();
    out.rows += 1;
    out.tech += parseNumber(row[iTech] ?? "");
    out.retail += parseNumber(row[iRetail] ?? "");
    out.fresh += parseNumber(row[iNew] ?? "");
    out.again += parseNumber(row[iReturn] ?? "");
    out.next += parseNumber(row[iNext] ?? "");
    if (store && month) groups.add(`${store}|${month}`);
  }
  out.storeMonths = groups.size;
  return out;
}

/** 次回予約率。店の合計は退社月以降を除いた行。人の率は同じ月の新しい回答だけ。名前は返さない。 */
export function reservationRates(table: string[][]): { stores: RateRow[]; people: RateRow[] } {
  const header = table[0] ?? [];
  const iDate = col(header, "回答日時");
  const iStore = col(header, "所属店舗");
  const iName = col(header, "氏名");
  const iSystem = col(header, "システム表示名");
  const iNew = col(header, "新規客数");
  const iReturn = col(header, "再来");
  const iNext = col(header, "次回予約");
  const iNick = nicknameColumn(header, table.slice(1));
  const people = new Map<string, { store: string; month: string; date: string; next: number; customers: number }>();
  const storeBag = new Map<string, { next: number; customers: number }>();
  for (const row of table.slice(1)) {
    const date = (row[iDate] ?? "").match(/(\d{4}-\d{2}-\d{2})/)?.[1] ?? "";
    if (!date || date < START) continue;
    const nick = iNick >= 0 ? (row[iNick] ?? "") : "";
    if (isTest(row[iName] ?? "") || isTest(row[iSystem] ?? "") || isTest(nick)) continue;
    const month = reportMonth(row[iDate] ?? "");
    const store = foldStore(row[iStore] ?? "");
    if (!store || !month) continue;
    const next = parseNumber(row[iNext] ?? "");
    const customers = parseNumber(row[iNew] ?? "") + parseNumber(row[iReturn] ?? "");
    const who = nameKey(row[iName] ?? "") || nameKey(row[iSystem] ?? "");
    if (!isRetired(row[iName] ?? "", store, month) && !isRetired(row[iSystem] ?? "", store, month)) {
      const bag = storeBag.get(`${store}|${month}`) ?? { next: 0, customers: 0 };
      bag.next += next;
      bag.customers += customers;
      storeBag.set(`${store}|${month}`, bag);
    }
    if (who) {
      const key = `${store}|${month}|${who}`;
      const cur = people.get(key);
      if (!cur || date > cur.date) people.set(key, { store, month, date, next, customers });
    }
  }
  return {
    stores: [...storeBag.entries()].map(([key, v]) => {
      const [store, month] = key.split("|");
      const rate = rateOf(v.next, v.customers);
      return { store, month, rate, gap: gapOf(v.next, v.customers, rate) };
    }),
    people: [...people.values()].map((v) => {
      const rate = rateOf(v.next, v.customers);
      return { store: v.store, month: v.month, rate, gap: gapOf(v.next, v.customers, rate) };
    }),
  };
}

export function parseReportCsv(text: string): string[][] {
  return text.split("\n").filter((l) => l.length > 0).map(parseCSVLine);
}

export async function fetchMonthlyCsv(fetchImpl: typeof fetch = fetch): Promise<string> {
  const res = await fetchImpl(URL);
  if (!res.ok) throw new Error(`monthly-sheet ${res.status}`);
  return res.text();
}
