/**
 * 広告シート 1z5JU を匿名 CSV で読み、画面の関数を使わずに集計する。
 * 公式の広告項目のうち、このシートだけで出るもの。AC1・AG1・A3 は対象外。
 * run.ts / evaluate.ts からは呼ばない。
 */

const SHEET = "1z5JU-Onf6wiqydFUeYYoQ0czXByyZbqH4JODWkYh6Ts";

const PREFS = ["北海道","青森","秋田","岩手","宮城","山形","福島","東京","神奈川","埼玉","千葉","茨城","栃木","群馬","新潟","富山","石川","福井","愛知","岐阜","三重","静岡","大阪","兵庫","京都","奈良","滋賀","和歌山","広島","岡山","鳥取","島根","山口","香川","徳島","愛媛","高知","福岡","佐賀","長崎","熊本","大分","宮崎","鹿児島","沖縄"];
const CITY_TO_PREF: Record<string, string> = { 帯広: "北海道", 札幌: "北海道", 函館: "北海道", 旭川: "北海道", 名古屋: "愛知", 横浜: "神奈川", 神戸: "兵庫", 岡本: "兵庫" };

export const ADS_ITEM_IDS = ["A1","A2","A4","A5","A6","A10","A11","A12","A13","AK1","AK2","AK3","AK4","AK5","AK6","AK7","AK8","AK9","AF1","AF3"] as const;

export type AdsTotals = {
  month: string;
  shukyaku: { spend: number; lead: number; impr: number; click: number; freqWeighted: number; line: number; budget: number };
  kyujin: { spend: number; lead: number; impr: number; click: number; freqWeighted: number; line: number; budget: number; other: number };
  latestDate: string;
  missingEdges: number;
};

export type IndMismatch = { id: string; store: string; month: string; count: number };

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
  return text.split("\n").filter((l) => l.length > 0).map(parseCSVLine);
}

function num(v: string): number {
  const n = parseFloat(String(v ?? "").replace(/[",\s¥%]/g, ""));
  return Number.isNaN(n) ? 0 : n;
}

export function toYmd(v: string): string {
  const s = String(v ?? "").trim();
  if (!s) return "";
  let m = s.match(/Date\((\d+),(\d+),(\d+)/);
  if (m) return `${m[1]}-${String(+m[2] + 1).padStart(2, "0")}-${String(+m[3]).padStart(2, "0")}`;
  m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (m) return `${m[1]}-${String(+m[2]).padStart(2, "0")}-${String(+m[3]).padStart(2, "0")}`;
  return s.slice(0, 10);
}

export function campaignType(name: string): "集客" | "求人" | "" {
  if (!name) return "";
  if (name.indexOf("集客") === 0) return "集客";
  if (name.indexOf("求人") === 0) return "求人";
  const segs = name.split("/").map((t) => t.trim());
  const hasS = segs.includes("集客");
  const hasK = segs.includes("求人");
  if (hasS && !hasK) return "集客";
  if (hasK && !hasS) return "求人";
  return "";
}

function headerIndex(header: string[], name: string): number {
  return header.findIndex((h) => h.trim() === name);
}

function dayBefore(d: string): string {
  const p = d.split("-").map(Number);
  const dt = new Date(p[0], p[1] - 1, p[2]);
  dt.setDate(dt.getDate() - 1);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const day = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function tagToPref(s: string): string {
  for (const p of PREFS) if (s.indexOf(p) === 0) return p;
  for (const c of Object.keys(CITY_TO_PREF)) if (s.indexOf(c) === 0) return CITY_TO_PREF[c];
  return "";
}

export function latestMonth(dates: string[]): string {
  let max = "";
  for (const d of dates) if (d > max) max = d;
  return max.slice(0, 7);
}

export function adsTotals(monet: string[][], lmessage: string[][], meta: string[][], regionBases: string[]): AdsTotals {
  const mh = monet[0] ?? [];
  const col = (n: string) => headerIndex(mh, n);
  const iDate = col("日付");
  const iCamp = col("キャンペーン名");
  const iSpend = col("消化額");
  const iLead = col("リード数");
  const iFreq = col("フリークエンシー");
  const iImpr = col("インプレッション");
  const iClick = col("クリック");
  const dates: string[] = [];
  const rows: { date: string; camp: string; spend: number; lead: number; impr: number; click: number; freq: number }[] = [];
  for (const r of monet.slice(1)) {
    const date = toYmd(r[iDate] ?? "");
    if (date) dates.push(date);
    rows.push({
      date,
      camp: r[iCamp] ?? "",
      spend: num(r[iSpend] ?? ""),
      lead: num(r[iLead] ?? ""),
      impr: num(r[iImpr] ?? ""),
      click: num(r[iClick] ?? ""),
      freq: num(r[iFreq] ?? ""),
    });
  }
  const month = latestMonth(dates);
  const since = `${month}-01`;
  const until = dates.filter((d) => d.startsWith(month)).sort().at(-1) ?? since;
  const bucket = () => ({ spend: 0, lead: 0, impr: 0, click: 0, freqWeighted: 0, line: 0, budget: 0, other: 0 });
  const shukyaku = bucket();
  const kyujin = bucket();
  for (const row of rows) {
    if (!row.date || row.date < since || row.date > until) continue;
    const kind = campaignType(row.camp);
    const target = kind === "集客" ? shukyaku : kind === "求人" ? kyujin : null;
    if (!target) continue;
    target.spend += row.spend;
    target.lead += row.lead;
    target.impr += row.impr;
    target.click += row.click;
    target.freqWeighted += row.freq * row.impr;
  }
  const lh = lmessage[0] ?? [];
  const ld = headerIndex(lh, "取得日");
  const lcat = headerIndex(lh, "区分");
  const ltagId = headerIndex(lh, "タグID");
  const ltag = headerIndex(lh, "タグ名");
  const lbot = headerIndex(lh, "ボットID");
  const lcount = headerIndex(lh, "友だち数");
  const lmRows = lmessage.slice(1).map((r) => ({
    date: toYmd(r[ld] ?? ""),
    category: r[lcat] ?? "",
    tagId: r[ltagId] ?? "",
    tagName: r[ltag] ?? "",
    botId: r[lbot] ?? "",
    count: num(r[lcount] ?? ""),
  }));
  const before = dayBefore(since);
  const missingEdges = missingDayCount(dates, since, until);
  const startMap = new Map<string, { date: string; count: number }>();
  const endMap = new Map<string, (typeof lmRows)[number]>();
  for (const r of lmRows) {
    const key = `${r.botId}|${r.tagId}`;
    if (r.date <= before) {
      const cur = startMap.get(key);
      if (!cur || cur.date < r.date) startMap.set(key, { date: r.date, count: r.count });
    }
    if (r.date <= until) {
      const cur = endMap.get(key);
      if (!cur || cur.date < r.date) endMap.set(key, r);
    }
  }
  const regions = new Set(regionBases);
  for (const end of endMap.values()) {
    if ((end.tagName || "").startsWith("_")) continue;
    const start = startMap.get(`${end.botId}|${end.tagId}`);
    const delta = Math.max(0, end.count - (start?.count ?? 0));
    if (end.category === "集客") shukyaku.line += delta;
    else if (end.category === "求人") {
      const pref = tagToPref((end.tagName || "").replace(/流入$/, ""));
      if (pref) kyujin.line += delta;
      else if (delta > 0) kyujin.other += delta;
    }
    void regions;
  }
  const ah = meta[0] ?? [];
  const an = headerIndex(ah, "広告セット名");
  const ab = headerIndex(ah, "1日予算");
  for (const r of meta.slice(1)) {
    const kind = campaignType(r[an] ?? "");
    const budget = num(r[ab] ?? "");
    if (kind === "集客") shukyaku.budget += budget;
    else if (kind === "求人") kyujin.budget += budget;
  }
  return { month, shukyaku, kyujin, latestDate: dates.sort().at(-1) ?? "", missingEdges };
}

function fmtDay(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** 画面の抜け日と同じ。データの最初の日と期間の重なりで、行の無い日を数える。 */
function missingDayCount(dates: string[], since: string, until: string): number {
  const present = dates.filter(Boolean);
  if (!present.length || !since || !until) return 0;
  let min = present[0];
  let max = present[0];
  for (const d of present) {
    if (d < min) min = d;
    if (d > max) max = d;
  }
  const from = since > min ? since : min;
  const to = until < max ? until : max;
  if (from > to) return 0;
  const have = new Set(present);
  const p = from.split("-").map(Number);
  const cursor = new Date(p[0], p[1] - 1, p[2]);
  let n = 0;
  for (let i = 0; i < 4000; i++) {
    const s = fmtDay(cursor);
    if (s > to) break;
    if (!have.has(s)) n += 1;
    cursor.setDate(cursor.getDate() + 1);
  }
  return n;
}

function ratio(n: number, d: number): number {
  return d > 0 ? n / d : 0;
}

export function adsNumbers(t: AdsTotals): Record<string, number> {
  const s = t.shukyaku;
  const k = t.kyujin;
  return {
    A1: s.budget,
    A2: s.spend,
    A4: s.line,
    A5: ratio(s.spend, s.line),
    A6: s.lead,
    A10: ratio(s.spend, s.lead),
    A11: ratio(s.click, s.impr),
    A12: ratio(s.spend, s.click),
    A13: ratio(s.freqWeighted, s.impr),
    AK1: k.budget,
    AK2: k.spend,
    AK3: k.line,
    AK4: ratio(k.spend, k.line),
    AK5: k.lead,
    AK6: ratio(k.spend, k.lead),
    AK7: ratio(k.click, k.impr),
    AK8: ratio(k.spend, k.click),
    AK9: ratio(k.freqWeighted, k.impr),
    AF1: t.latestDate ? 1 : 0,
    AF3: t.missingEdges,
    AF3b: k.other,
  };
}

export function diffAds(current: Record<string, number>, next: Record<string, number>, month: string): IndMismatch[] {
  const out: IndMismatch[] = [];
  for (const id of Object.keys(next)) {
    const a = current[id];
    const b = next[id];
    if (a === undefined || Math.abs(a - b) > 1e-6) out.push({ id, store: "", month, count: 1 });
  }
  return out;
}

export async function fetchAdsCsv(sheet: string, fetchImpl: typeof fetch = fetch): Promise<string[][]> {
  const url = `https://docs.google.com/spreadsheets/d/${SHEET}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(sheet)}`;
  const res = await fetchImpl(url);
  if (!res.ok) throw new Error(`ads-sheet ${res.status}`);
  return parseCsv(await res.text());
}
