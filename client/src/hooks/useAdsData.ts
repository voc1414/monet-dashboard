/**
 * monet Meta広告ダッシュボードのデータフック。
 *
 * データソース: スプレッドシート「monet Meta広告 月次データ」(1z5JU…)。
 *   - monet シート      … 1行 = 日付 × 広告セット の実績（消化額/リード/クリック/インプ/フリーク）
 *   - lmessage シート    … 流入タグ別の累計友だち数（日次・累積）→ 期間内の増分 = LINE登録数
 *   - adset_meta シート  … 広告セット名 × 1日予算 × 最終変更日
 *
 * 集計ロジックは GAS Webアプリ(monet-meta-ads-sync / webapp.gs)の
 * getDashboardData / getLmessageData を忠実に移植したもの。FC非ログインで閲覧できるよう
 * gviz CSV を匿名読み(credentials:'omit' 相当の素のfetch)する。集計値のみでPIIなし。
 */
import { useEffect, useState } from "react";
import { singleStoreAreas, masterRegionBases, LEGACY_STORE_NAMES } from "@/lib/storeNameFromMaster";
import { STORE_MASTER } from "@/data/storeMaster";

const SPREADSHEET_ID = "1z5JU-Onf6wiqydFUeYYoQ0czXByyZbqH4JODWkYh6Ts";

// ===== CSV パース =====
function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') {
          current += '"';
          i++;
        } else inQuotes = false;
      } else current += ch;
    } else {
      if (ch === '"') inQuotes = true;
      else if (ch === ",") {
        result.push(current);
        current = "";
      } else if (ch === "\r") {
        /* skip */
      } else current += ch;
    }
  }
  result.push(current);
  return result;
}

function parseCsv(text: string): string[][] {
  return text
    .split("\n")
    .filter((l) => l.length > 0)
    .map(parseCSVLine);
}

function num(v: unknown): number {
  if (v == null) return 0;
  const n = parseFloat(String(v).replace(/[",\s¥%]/g, ""));
  return isNaN(n) ? 0 : n;
}

/** gviz CSV のセル値（日付/yyyy-mm-dd/yyyy/mm/dd/Date(y,m,d)）を 'YYYY-MM-DD' に正規化 */
function toYmd(v: unknown): string {
  if (v == null) return "";
  const s = String(v).trim();
  if (!s) return "";
  let m = s.match(/Date\((\d+),(\d+),(\d+)/); // gviz JSON風（月は0始まり）
  if (m) {
    const y = +m[1];
    const mo = +m[2] + 1;
    const d = +m[3];
    return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  }
  m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (m)
    return `${m[1]}-${String(+m[2]).padStart(2, "0")}-${String(+m[3]).padStart(2, "0")}`;
  m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/); // M/D/YYYY
  if (m)
    return `${m[3]}-${String(+m[1]).padStart(2, "0")}-${String(+m[2]).padStart(2, "0")}`;
  const dt = new Date(s);
  if (!isNaN(dt.getTime()))
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(
      dt.getDate()
    ).padStart(2, "0")}`;
  return s;
}

async function fetchSheet(sheet: string): Promise<string[][]> {
  const url = `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(
    sheet
  )}`;
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`${sheet} 取得失敗 (${resp.status})`);
  return parseCsv(await resp.text());
}

// ===== 型 =====
export interface MonetRow {
  date: string; // YYYY-MM-DD
  kubun: string; // 直営 / FC
  region: string; // 地域
  tenpo: string; // 店舗
  camp: string; // キャンペーン名
  adset: string; // 広告セット名
  spend: number;
  lead: number;
  freq: number;
  impr: number;
  click: number;
}
export interface LmsgRow {
  date: string;
  botId: string;
  botName: string;
  category: string; // 集客 / 求人
  tagId: string;
  tagName: string;
  count: number;
}
export interface AdsetMeta {
  dailyBudget: number;
  updatedTime: string | null;
}
export interface RawAds {
  monet: MonetRow[];
  lmessage: LmsgRow[];
  adsetMeta: Record<string, AdsetMeta>;
}

export interface Bucket {
  lead: number;
  spend: number;
  impr: number;
  click: number;
  freqWeighted: number;
  dailyBudget?: number;
  lastUpdated?: string;
}
export interface StoreRow {
  name: string;
  kubun: string;
  region: string;
  shukyaku: Bucket;
  kyujin: Bucket;
  total_spend: number;
}
export interface NamedRow {
  name: string;
  shukyaku: Bucket;
  kyujin: Bucket;
}
export interface RegionRow {
  name: string;
  region: string;
  shukyaku: Bucket;
  kyujin: Bucket;
  total_spend: number;
}
/** LINE登録の差分で実際に使った起点・終点。選択期間の端の行が無いと、日数がずれる。 */
export interface LineWindow {
  requestedSince: string;
  requestedUntil: string;
  /** 起点に使った行の日付（開始日の前日以前で最新）。無ければ空 */
  baselineDate: string;
  /** 終点に使った行の日付（終了日以前で最新）。無ければ空 */
  endDate: string;
  /** 差分に含まれる最初の日（起点行の翌日。端がずれていなければ選択期間の開始日） */
  countedSince: string;
  /** 差分に含まれる最後の日（終点の行。端がずれていなければ選択期間の終了日） */
  countedUntil: string;
  countedDays: number;
  /** 端の行が無く、数えた日数が選択期間と違う */
  edgeShifted: boolean;
  /** 合計の日数をずらした欠損日（開始前日、または終了日） */
  missingEdges: string[];
}

/** 求人で都道府県・都市名が付かない流入。エリア合計や全体のLINE登録には入れない。 */
export interface KyujinOtherLine {
  tagId: string;
  tagName: string;
  count: number;
}

export interface LmessageData {
  byStoreShort: Record<string, number>;
  byRegion: Record<string, number>;
  /**
   * 求人のうち、名前の先頭が都道府県でも既知の都市でもない流入。
   * 同じ人にエリアの流入タグも付いていることがあり、二重に数えない。
   * エリア合計・全体のLINE登録合計・登録単価・登録率の分子には含めない。
   */
  kyujinOther: KyujinOtherLine[];
  asOf: string;
  window: LineWindow;
}

/** 画面に出す求人のエリアなし流入。0人のときは出さない。 */
export const KYUJIN_OTHER_LABEL = "その他（エリアなし）";

/**
 * 全体のLINE登録。求人の「その他（エリアなし）」は含めない。
 * 登録単価と登録率の分子もこの数にする（その他を足すと、エリアタグと二重になる）。
 */
export function lineRegistrationTotal(lm: Pick<LmessageData, "byStoreShort" | "byRegion">): number {
  let n = 0;
  for (const k in lm.byStoreShort) n += lm.byStoreShort[k] || 0;
  for (const k in lm.byRegion) n += lm.byRegion[k] || 0;
  return n;
}

/** 求人エリア行のLINE登録合計。その他は byRegion に入っていない。 */
export function kyujinAreaLineTotal(byRegion: Record<string, number>): number {
  let n = 0;
  for (const k in byRegion) n += byRegion[k] || 0;
  return n;
}

export function kyujinOtherTotal(lines: KyujinOtherLine[]): number {
  return lines.reduce((n, line) => n + (line.count > 0 ? line.count : 0), 0);
}

/**
 * 求人セクションの要約。人数が0のときは null（帯を出さない）。
 * タグごとの内訳はこの文字列に入れない。
 */
export function kyujinOtherSummary(lines: KyujinOtherLine[]): string | null {
  const total = kyujinOtherTotal(lines);
  if (total <= 0) return null;
  return `${KYUJIN_OTHER_LABEL} ${total}人`;
}

export interface SpendLead {
  spend: number;
  lead: number;
}

/** LINE登録と同じ実期間で足した消化額・リード。按分はしない。 */
export interface LineAligned {
  shukyaku: SpendLead;
  kyujin: SpendLead;
  shukyakuByStore: Record<string, SpendLead>;
  kyujinByRegion: Record<string, SpendLead>;
}

export interface DashboardData {
  period: { days: number; value: string; label: string; since: string; until: string };
  cur: { shukyaku: Bucket; kyujin: Bucket };
  prev: {
    shukyaku: { lead: number; spend: number };
    kyujin: { lead: number; spend: number };
  };
  chokuei: StoreRow[];
  fc: StoreRow[];
  byCampaign: NamedRow[];
  byAdset: NamedRow[];
  kyujinByRegion: RegionRow[];
  series: { labels: string[]; shukyaku: number[]; kyujin: number[] };
  filters: { campaignList: string[]; storeList: string[]; regionList: string[] };
  updatedAt: string;
  lmessage: LmessageData;
  /** LINE登録の差分と同じ日の消化額・リード（端がずれたときは選択期間と違う） */
  lineAligned: LineAligned;
}

// ===== 期間プリセット解決（webapp.gs resolvePeriod を移植）=====
function fmt(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}
function dayDiff(a: Date, b: Date): number {
  return Math.round((a.getTime() - b.getTime()) / 86400000) + 1;
}
function shiftDays(d: Date, days: number): Date {
  const next = new Date(d.getTime());
  next.setDate(next.getDate() + days);
  return next;
}

/** 広告画面を開いたときの期間。過去30日（昨日まで）。 */
export const DEFAULT_ADS_PERIOD = "30";

/** 期間セレクタの選択肢。画面とテストで同じ並びを使う。 */
export const ADS_PERIOD_OPTIONS: { value: string; label: string }[] = [
  { value: "7", label: "過去7日" },
  { value: "30", label: "過去30日" },
  { value: "90", label: "過去3ヶ月" },
  { value: "180", label: "過去6ヶ月" },
  { value: "this-month", label: "今月" },
  { value: "last-month", label: "先月" },
  { value: "this-year", label: "今年" },
  { value: "last-year", label: "前年" },
];

export function resolvePeriod(period: string, now: Date = new Date()) {
  const today = new Date(now.getTime());
  today.setHours(0, 0, 0, 0);
  const y = today.getFullYear();
  const m = today.getMonth();
  let since: Date,
    until: Date,
    prevSince: Date,
    prevUntil: Date,
    label: string,
    value: string,
    days: number;

  if (period === "this-month") {
    since = new Date(y, m, 1);
    until = today;
    prevSince = new Date(y, m - 1, 1);
    const elapsed = dayDiff(today, since);
    prevUntil = new Date(prevSince);
    prevUntil.setDate(prevSince.getDate() + elapsed - 1);
    label = "今月";
    value = "this-month";
    days = elapsed;
  } else if (period === "last-month") {
    since = new Date(y, m - 1, 1);
    until = new Date(y, m, 0);
    prevSince = new Date(y, m - 2, 1);
    prevUntil = new Date(y, m - 1, 0);
    label = "先月";
    value = "last-month";
    days = dayDiff(until, since);
  } else if (period === "this-year") {
    since = new Date(y, 0, 1);
    until = today;
    prevSince = new Date(y - 1, 0, 1);
    const elapsed = dayDiff(today, since);
    prevUntil = new Date(prevSince);
    prevUntil.setDate(prevSince.getDate() + elapsed - 1);
    label = "今年";
    value = "this-year";
    days = elapsed;
  } else if (period === "last-year") {
    since = new Date(y - 1, 0, 1);
    until = new Date(y - 1, 11, 31);
    prevSince = new Date(y - 2, 0, 1);
    prevUntil = new Date(y - 2, 11, 31);
    label = "前年";
    value = "last-year";
    days = 365;
  } else {
    // 日数指定（過去7日・過去30日など）は昨日まで。当日はまだ増える途中なので含めない。
    days = parseInt(period, 10) || 30;
    until = shiftDays(today, -1);
    since = shiftDays(until, -(days - 1));
    prevUntil = shiftDays(since, -1);
    prevSince = shiftDays(prevUntil, -(days - 1));
    label = "過去" + days + "日";
    value = String(days);
  }
  return {
    since,
    until,
    prevSince,
    prevUntil,
    sinceStr: fmt(since),
    untilStr: fmt(until),
    prevSinceStr: fmt(prevSince),
    prevUntilStr: fmt(prevUntil),
    label,
    value,
    days,
  };
}

// ===== ヘルパ（webapp.gs を移植）=====
// キャンペーン名の形式は 2026-10-07 に変わった（SyncWith 経由で届く名前）。
//   旧: {種別}/モネ/{地域}/{目的}/{区分}      例: 集客/モネ/大阪/リード/直営
//   新: モネ/{地域}エリア/{種別}/{区分}[/...]  例: モネ/大阪エリア/集客/直営
// 以前は先頭が「集客」「求人」の名前しか数えておらず、10/7 以降の行が全部集計から落ちていた。
// 先頭一致（旧形式）を優先し、無ければ「/」区切りのどこかに「集客」「求人」ちょうどの区切りがあるかで判定する。
// ※ シートの「区分」列は 直営/FC で、集客/求人 の区別には使えない。
export function getCampaignType(name: string): "集客" | "求人" | "" {
  if (!name) return "";
  if (name.indexOf("集客") === 0) return "集客";
  if (name.indexOf("求人") === 0) return "求人";
  const segs = name.split("/").map((t) => t.trim());
  const hasShukyaku = segs.includes("集客");
  const hasKyujin = segs.includes("求人");
  if (hasShukyaku && !hasKyujin) return "集客";
  if (hasKyujin && !hasShukyaku) return "求人";
  return "";
}
// 「大阪」のようにエリア接尾辞なしで来た場合に補うための既知エリア。
// Notion の店舗一覧にあるエリアは自動で加わる（新エリアを開いても書き足さなくてよい）。
const KNOWN_REGIONS = Array.from(new Set(["大阪", "広島", "福岡", "岡山", "兵庫", ...masterRegionBases()]));
export function normalizeRegion(r: string): string | null {
  if (!r) return null;
  for (const base of KNOWN_REGIONS) {
    if (r === base || r === base + "エリア") return base + "エリア";
  }
  if (/エリア$/.test(r)) return r;
  return null;
}
function blankBucket(): Bucket {
  return { lead: 0, spend: 0, impr: 0, click: 0, freqWeighted: 0 };
}
function addToBucket(b: Bucket, lead: number, spend: number, impr: number, click: number, freq: number) {
  b.lead += lead;
  b.spend += spend;
  b.impr += impr;
  b.click += click;
  b.freqWeighted += freq * impr;
}

// 求人エリア集計用（lmessage byRegion 用 都道府県判定）
const PREFS = [
  "北海道","青森","秋田","岩手","宮城","山形","福島","東京","神奈川","埼玉","千葉","茨城","栃木","群馬","新潟","富山","石川","福井","愛知","岐阜","三重","静岡","大阪","兵庫","京都","奈良","滋賀","和歌山","広島","岡山","鳥取","島根","山口","香川","徳島","愛媛","高知","福岡","佐賀","長崎","熊本","大分","宮崎","鹿児島","沖縄",
];
const CITY_TO_PREF: Record<string, string> = {
  帯広: "北海道", 札幌: "北海道", 函館: "北海道", 旭川: "北海道",
  名古屋: "愛知", 横浜: "神奈川", 神戸: "兵庫", 岡本: "兵庫",
};
function tagToPref(s: string): string {
  for (let i = 0; i < PREFS.length; i++) if (s.indexOf(PREFS[i]) === 0) return PREFS[i];
  for (const c in CITY_TO_PREF) if (s.indexOf(c) === 0) return CITY_TO_PREF[c];
  return "";
}
function dayBefore(d: string): string {
  if (!d || d === "1900-01-01") return "1899-12-31";
  const p = d.split("-");
  const dt = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  dt.setDate(dt.getDate() - 1);
  return fmt(dt);
}

function parseYmd(ymd: string): Date {
  const p = ymd.split("-").map(Number);
  return new Date(p[0], p[1] - 1, p[2]);
}

function addYmd(ymd: string, days: number): string {
  const dt = parseYmd(ymd);
  dt.setDate(dt.getDate() + days);
  return fmt(dt);
}

function inclusiveDays(since: string, until: string): number {
  if (!since || !until || since > until) return 0;
  return dayDiff(parseYmd(until), parseYmd(since));
}

function eachYmd(from: string, to: string): string[] {
  if (!from || !to || from > to) return [];
  const out: string[] = [];
  const d = parseYmd(from);
  for (let i = 0; i < 4000; i++) {
    const s = fmt(d);
    out.push(s);
    if (s >= to) break;
    d.setDate(d.getDate() + 1);
  }
  return out;
}

function latestOnOrBefore(dates: Set<string>, day: string): string {
  let best = "";
  for (const d of dates) {
    if (d <= day && d > best) best = d;
  }
  return best;
}

/**
 * 選択期間に対して、lmessage の累計差分が実際に使った行の日付を返す。
 * 端（開始日の前日・終了日）の行が、シートの最初〜最新のあいだで欠けているときだけ日数がずれる。
 * 最新日より後（まだ届いていない日）と、期間の途中だけの欠けは、端のずれにしない。
 */
export function resolveLineWindow(dates: Iterable<string>, since: string, until: string): LineWindow {
  const present = new Set<string>();
  let min = "";
  let max = "";
  for (const raw of dates) {
    const d = raw || "";
    if (!d) continue;
    present.add(d);
    if (!min || d < min) min = d;
    if (!max || d > max) max = d;
  }
  const requestedDays = inclusiveDays(since, until);
  const base: LineWindow = {
    requestedSince: since,
    requestedUntil: until,
    baselineDate: "",
    endDate: "",
    countedSince: since,
    countedUntil: until,
    countedDays: requestedDays,
    edgeShifted: false,
    missingEdges: [],
  };
  if (!min || !since || !until) return base;

  const expectedBaseline = dayBefore(since);
  const baselineDate = latestOnOrBefore(present, expectedBaseline);
  const endDate = latestOnOrBefore(present, until);
  const inSpan = (d: string) => d >= min && d <= max;
  const startHole = inSpan(expectedBaseline) && !present.has(expectedBaseline);
  const endHole = inSpan(until) && !present.has(until);
  const missingEdges: string[] = [];
  if (startHole) {
    const from = baselineDate ? addYmd(baselineDate, 1) : expectedBaseline;
    for (const d of eachYmd(from, expectedBaseline)) {
      if (!present.has(d)) missingEdges.push(d);
    }
  }
  if (endHole) {
    const from = endDate ? addYmd(endDate, 1) : until;
    for (const d of eachYmd(from, until)) {
      if (!present.has(d) && !missingEdges.includes(d)) missingEdges.push(d);
    }
  }
  const countedSince = startHole && baselineDate ? addYmd(baselineDate, 1) : since;
  const countedUntil = endHole && endDate ? endDate : until;
  return {
    requestedSince: since,
    requestedUntil: until,
    baselineDate,
    endDate,
    countedSince,
    countedUntil,
    countedDays: inclusiveDays(countedSince, countedUntil),
    edgeShifted: missingEdges.length > 0,
    missingEdges,
  };
}

/** 端がずれたとき、LINE登録数のそばに出す短い注記。ずれていなければ null。 */
export function formatLineWindowNote(window: LineWindow): string | null {
  if (!window.edgeShifted || window.missingEdges.length === 0 || !window.countedSince || !window.countedUntil) {
    return null;
  }
  const md = (ymd: string) => {
    const p = ymd.split("-");
    return `${Number(p[1])}/${Number(p[2])}`;
  };
  return `${window.missingEdges.map(md).join("・")}の行なし。LINE登録は${md(window.countedSince)}〜${md(window.countedUntil)}の${window.countedDays}日分で計算`;
}

/** 区分が集客でも、タグ名が _ で始まる試験用タグ（例 _ping2）は集計しない。 */
export function isTestLineTag(tagName: string): boolean {
  return (tagName || "").startsWith("_");
}

export function getLmessageData(rows: LmsgRow[], since: string, until: string): LmessageData {
  const sinceDay = since || "1900-01-01";
  const untilDay = until || "2099-12-31";
  const beforeSince = dayBefore(sinceDay);
  const window = resolveLineWindow(
    rows.map((r) => r.date),
    sinceDay,
    untilDay,
  );
  const startMap: Record<string, LmsgRow> = {};
  const endMap: Record<string, LmsgRow> = {};
  for (const r of rows) {
    const key = r.botId + "|" + r.tagId;
    const date = r.date;
    if (date <= beforeSince) {
      if (!startMap[key] || startMap[key].date < date) startMap[key] = r;
    }
    if (date <= untilDay) {
      if (!endMap[key] || endMap[key].date < date) endMap[key] = r;
    }
  }
  const byStoreShort: Record<string, number> = {};
  const byRegion: Record<string, number> = {};
  const kyujinOther: KyujinOtherLine[] = [];
  let maxDate = "";
  for (const k in endMap) {
    const end = endMap[k];
    const start = startMap[k];
    const startCount = start ? start.count : 0;
    const delta = end.count - startCount;
    const displayCount = delta > 0 ? delta : 0;
    const tag = end.tagName || "";
    const shortName = tag.replace(/流入$/, "");
    if (end.date > maxDate) maxDate = end.date;
    // _ で始まる試験タグは集客・求人とも集計しない（その他にも入れない）
    if (isTestLineTag(tag)) continue;
    if (end.category === "集客") {
      byStoreShort[shortName] = (byStoreShort[shortName] || 0) + displayCount;
    } else if (end.category === "求人") {
      const pref = tagToPref(shortName);
      if (pref) {
        const k2 = pref + "エリア";
        byRegion[k2] = (byRegion[k2] || 0) + displayCount;
      } else if (displayCount > 0) {
        // 先頭が都道府県・都市名でない求人タグは、名前を書き足さなくてもその他へ
        kyujinOther.push({ tagId: end.tagId || "", tagName: tag, count: displayCount });
      }
    }
  }
  kyujinOther.sort(
    (a, b) => b.count - a.count || a.tagName.localeCompare(b.tagName, "ja") || a.tagId.localeCompare(b.tagId),
  );
  return { byStoreShort, byRegion, kyujinOther, asOf: maxDate, window };
}

/** since〜until の消化額・リード。LINE登録の実期間に合わせるときに使う。空の since は下限なし。 */
export function campaignTotalsInRange(rows: MonetRow[], since: string, until: string): LineAligned {
  const shukyaku: SpendLead = { spend: 0, lead: 0 };
  const kyujin: SpendLead = { spend: 0, lead: 0 };
  const shukyakuByStore: Record<string, SpendLead> = {};
  const kyujinByRegion: Record<string, SpendLead> = {};
  for (const row of rows) {
    const date = row.date;
    if (!date) continue;
    if (since && date < since) continue;
    if (until && date > until) continue;
    const campType = getCampaignType(row.camp || "");
    if (campType === "集客") {
      shukyaku.lead += row.lead;
      shukyaku.spend += row.spend;
      if (row.tenpo) {
        const b = shukyakuByStore[row.tenpo] ?? { spend: 0, lead: 0 };
        b.lead += row.lead;
        b.spend += row.spend;
        shukyakuByStore[row.tenpo] = b;
      }
    } else if (campType === "求人") {
      kyujin.lead += row.lead;
      kyujin.spend += row.spend;
      const normReg = normalizeRegion(row.region || "");
      if (normReg) {
        const b = kyujinByRegion[normReg] ?? { spend: 0, lead: 0 };
        b.lead += row.lead;
        b.spend += row.spend;
        kyujinByRegion[normReg] = b;
      }
    }
  }
  return { shukyaku, kyujin, shukyakuByStore, kyujinByRegion };
}

// ===== メイン集計（webapp.gs getDashboardData を移植）=====
export function getDashboardData(raw: RawAds, period: string, now: Date = new Date()): DashboardData {
  const p = resolvePeriod(period, now);
  const adsetMetaMap = raw.adsetMeta;

  const aggMeta = (adsetSet: Set<string>): AdsetMeta => {
    let dailyBudget = 0;
    let lastUpdated: string | null = null;
    Array.from(adsetSet).forEach((an) => {
      const meta = adsetMetaMap[an];
      if (!meta) return;
      dailyBudget += meta.dailyBudget;
      if (meta.updatedTime && (!lastUpdated || meta.updatedTime > lastUpdated))
        lastUpdated = meta.updatedTime;
    });
    return { dailyBudget, updatedTime: lastUpdated };
  };

  const storeData: Record<
    string,
    { kubun: string; region: string; shukyakuAdsets: Set<string>; kyujinAdsets: Set<string>; shukyaku: Bucket; kyujin: Bucket }
  > = {};
  const campaignData: Record<string, { adsets: Set<string>; shukyaku: Bucket; kyujin: Bucket }> = {};
  const adsetData: Record<string, { shukyaku: Bucket; kyujin: Bucket }> = {};
  const kyujinByRegion: Record<string, { adsets: Set<string>; shukyaku: Bucket; kyujin: Bucket }> = {};

  const cur = { shukyaku: blankBucket(), kyujin: blankBucket() };
  const prev = { shukyaku: { lead: 0, spend: 0 }, kyujin: { lead: 0, spend: 0 } };
  const dailyMap: Record<string, { 集客: number; 求人: number }> = {};
  const allCampaigns = new Set<string>();

  for (const row of raw.monet) {
    const date = row.date;
    if (!date) continue;
    const tenpo = row.tenpo;
    const kubun = row.kubun || "";
    const region = row.region || "";
    const campName = row.camp || "";
    const adsetName = row.adset || "";
    const campType = getCampaignType(campName);
    const lead = row.lead;
    const spend = row.spend;
    const freq = row.freq;
    const impr = row.impr;
    const click = row.click;

    if (date >= p.sinceStr && date <= p.untilStr) {
      if (campName) allCampaigns.add(campName);

      if (campType === "集客") {
        cur.shukyaku.lead += lead; cur.shukyaku.spend += spend; cur.shukyaku.impr += impr; cur.shukyaku.click += click; cur.shukyaku.freqWeighted += freq * impr;
      } else if (campType === "求人") {
        cur.kyujin.lead += lead; cur.kyujin.spend += spend; cur.kyujin.impr += impr; cur.kyujin.click += click; cur.kyujin.freqWeighted += freq * impr;
      }

      if (tenpo) {
        if (!storeData[tenpo])
          storeData[tenpo] = { kubun, region, shukyakuAdsets: new Set(), kyujinAdsets: new Set(), shukyaku: blankBucket(), kyujin: blankBucket() };
        if (campType === "集客") {
          addToBucket(storeData[tenpo].shukyaku, lead, spend, impr, click, freq);
          if (adsetName) storeData[tenpo].shukyakuAdsets.add(adsetName);
        } else if (campType === "求人") {
          addToBucket(storeData[tenpo].kyujin, lead, spend, impr, click, freq);
          if (adsetName) storeData[tenpo].kyujinAdsets.add(adsetName);
        }
      }

      if (campName) {
        if (!campaignData[campName]) campaignData[campName] = { adsets: new Set(), shukyaku: blankBucket(), kyujin: blankBucket() };
        if (campType === "集客") addToBucket(campaignData[campName].shukyaku, lead, spend, impr, click, freq);
        else if (campType === "求人") addToBucket(campaignData[campName].kyujin, lead, spend, impr, click, freq);
        if (adsetName) campaignData[campName].adsets.add(adsetName);
      }

      if (adsetName) {
        if (!adsetData[adsetName]) adsetData[adsetName] = { shukyaku: blankBucket(), kyujin: blankBucket() };
        if (campType === "集客") addToBucket(adsetData[adsetName].shukyaku, lead, spend, impr, click, freq);
        else if (campType === "求人") addToBucket(adsetData[adsetName].kyujin, lead, spend, impr, click, freq);
      }

      if (campType === "求人") {
        const normReg = normalizeRegion(region);
        if (normReg) {
          if (!kyujinByRegion[normReg]) kyujinByRegion[normReg] = { adsets: new Set(), shukyaku: blankBucket(), kyujin: blankBucket() };
          addToBucket(kyujinByRegion[normReg].kyujin, lead, spend, impr, click, freq);
          if (adsetName) kyujinByRegion[normReg].adsets.add(adsetName);
        }
      }

      if (!dailyMap[date]) dailyMap[date] = { 集客: 0, 求人: 0 };
      if (campType) dailyMap[date][campType] += lead;
    } else if (date >= p.prevSinceStr && date <= p.prevUntilStr) {
      if (campType === "集客") { prev.shukyaku.lead += lead; prev.shukyaku.spend += spend; }
      else if (campType === "求人") { prev.kyujin.lead += lead; prev.kyujin.spend += spend; }
    }
  }

  const withMeta = (b: Bucket, set: Set<string>): Bucket => {
    const m = aggMeta(set);
    return { ...b, dailyBudget: m.dailyBudget, lastUpdated: m.updatedTime || "" };
  };

  const stores: StoreRow[] = Object.keys(storeData).map((name) => {
    const s = storeData[name];
    return {
      name,
      kubun: s.kubun,
      region: s.region || "",
      shukyaku: withMeta(s.shukyaku, s.shukyakuAdsets),
      kyujin: withMeta(s.kyujin, s.kyujinAdsets),
      total_spend: s.shukyaku.spend + s.kyujin.spend,
    };
  });
  const chokuei = stores.filter((s) => s.kubun === "直営").sort((a, b) => b.total_spend - a.total_spend);
  const fc = stores.filter((s) => s.kubun === "FC").sort((a, b) => b.total_spend - a.total_spend);

  const byCampaign: NamedRow[] = Object.keys(campaignData)
    .map((name) => {
      const b = campaignData[name];
      return { name, shukyaku: withMeta(b.shukyaku, b.adsets), kyujin: withMeta(b.kyujin, b.adsets) };
    })
    .sort((a, b) => b.shukyaku.spend + b.kyujin.spend - (a.shukyaku.spend + a.kyujin.spend));
  const byAdset: NamedRow[] = Object.keys(adsetData)
    .map((name) => {
      const b = adsetData[name];
      const set = new Set<string>([name]);
      return { name, shukyaku: withMeta(b.shukyaku, set), kyujin: withMeta(b.kyujin, set) };
    })
    .sort((a, b) => b.shukyaku.spend + b.kyujin.spend - (a.shukyaku.spend + a.kyujin.spend));
  const kyujinByRegionArr: RegionRow[] = Object.keys(kyujinByRegion)
    .map((name) => {
      const b = kyujinByRegion[name];
      return { name, region: name, shukyaku: b.shukyaku, kyujin: withMeta(b.kyujin, b.adsets), total_spend: b.kyujin.spend };
    })
    .sort((a, b) => b.kyujin.spend - a.kyujin.spend);

  const dates = Object.keys(dailyMap).sort();
  const series = {
    labels: dates,
    shukyaku: dates.map((d) => dailyMap[d]["集客"]),
    kyujin: dates.map((d) => dailyMap[d]["求人"]),
  };

  const storeList = Array.from(new Set([...chokuei, ...fc].map((s) => s.name))).sort();
  // エリアフィルタの選択肢。集客の店舗行だけから作ると、求人しか出していない
  // 新エリア（岡山・兵庫など、まだ開店していない出店予定地）が選べなくなるため、
  // 求人のエリア行と合算する（2026-08-19 修正）。
  const regionList = Array.from(
    new Set(
      [
        ...[...chokuei, ...fc].map((s) => normalizeRegion(s.region)),
        ...kyujinByRegionArr.map((r) => r.region),
      ].filter((r): r is string => !!r)
    )
  ).sort();

  const lmessage = getLmessageData(raw.lmessage, p.sinceStr, p.untilStr);
  return {
    period: { days: p.days, value: p.value, label: p.label, since: p.sinceStr, until: p.untilStr },
    cur,
    prev,
    chokuei,
    fc,
    byCampaign,
    byAdset,
    kyujinByRegion: kyujinByRegionArr,
    series,
    filters: { campaignList: Array.from(allCampaigns).sort(), storeList, regionList },
    updatedAt:
      `${fmt(new Date())} ` +
      `${String(new Date().getHours()).padStart(2, "0")}:${String(new Date().getMinutes()).padStart(2, "0")}`,
    lmessage,
    lineAligned: campaignTotalsInRange(raw.monet, lmessage.window.countedSince, lmessage.window.countedUntil),
  };
}

// ===== 店舗・地域の補完 =====
// SyncWith から来る行は、開店前の新店だと「店舗」欄が空で届く（求人は元々エリア単位、
// 集客も店舗欄が未設定のまま配信が始まる）。そのままだと店舗別一覧に立たず、
// 消化額がどの店舗行にも入らない。キャンペーン名から補う。
//
// キャンペーン名の形式:
//   旧: {種別}/モネ/{地域}/{目的}/{区分}  例: 集客/モネ/岡山/リード/FC
//   新: モネ/{地域}エリア/{種別}/{区分}   例: モネ/大阪エリア/集客/直営（2026-10-07〜）
export function regionFromCampaign(camp: string): string | null {
  const t = (camp || "").split("/").map((x) => x.trim());
  const withArea = t.find((x) => /^.+エリア$/.test(x));
  if (withArea) return withArea;
  if (t[0] !== "集客" && t[0] !== "求人") return null;
  const base = t[2] || "";
  return base ? `${base}エリア` : null;
}

// 広告セット名から店舗を読む（例: 「モネ/大阪エリア/堀江院2nd/集客/直営」→ 堀江2nd院）。
// 店舗欄が空で届く行（10/7 以降の堀江院2nd など）を店舗別一覧に立てるために使う。
// 「院」と空白を外した形で、既知の店舗名（シートの店舗欄に出てくる表記 → 店舗マスタの順）と
// 区切りが完全一致したときだけ採用する（部分一致だと「堀江院2nd」が「堀江院」に吸われる）。
const storeKey = (s: string) => (s || "").replace(/[\s　]/g, "").replace(/院/g, "");
export function storeFromAdset(adset: string, knownStores: string[]): string | null {
  const byKey = new Map<string, string>();
  for (const n of knownStores) {
    const k = storeKey(n);
    if (k.length >= 2 && !byKey.has(k)) byKey.set(k, n);
  }
  const segs = (adset || "").split("/").map((x) => x.replace(/^.*―\s*/, "").trim());
  for (const seg of segs) {
    const hit = byKey.get(storeKey(seg));
    if (hit) return hit;
  }
  return null;
}

// 1エリア＝1店舗のエリアだけ、地域から店舗を特定できる。
// 開店日がある店だけを数える。上書きは adsStoreFill.json（兵庫→芦屋院、群馬→高崎院。2026-11-29 林さん）。
// 大阪・広島・福岡のように、開店日がある店が複数のエリアは補完しない（上書きがあるエリアを除く）。
// Notion の店舗一覧から自動で決まる。開店日がある新店をそのエリアに足すと、補完対象から外れる。
const SINGLE_STORE_AREA: Record<string, string> = singleStoreAreas();

/**
 * 空の地域・店舗を補う。値が入っていれば必ずそちらを優先する。
 * 店舗: 店舗欄 → 広告セット名の店舗名（knownStores と一致したときだけ）→ 1エリア1店舗のエリア
 */
export function fillRegionAndStore(
  camp: string,
  rawRegion: string,
  rawTenpo: string,
  adset = "",
  knownStores: string[] = [],
  areaMap: Record<string, string> = SINGLE_STORE_AREA,
): { region: string; tenpo: string } {
  const region = (rawRegion || "").trim() || regionFromCampaign(camp) || regionFromCampaign(adset) || "";
  const filled =
    (rawTenpo || "").trim() ||
    storeFromAdset(adset, knownStores) ||
    areaMap[region] ||
    "";
  // 旧表記（例「本通院」）は店舗マスタの正式名にそろえ、LINE登録・新規数と同じ店舗行にまとめる。
  const tenpo = LEGACY_STORE_NAMES[filled] ?? filled;
  return { region, tenpo };
}

/** since〜until（YYYY-MM-DD）のうち、dates に1件も無い日を返す */
/**
 * 選択期間と、シートに日付がある範囲の重なりで、1行も無い日を返す。
 * 期間を変えると LINE登録・広告の抜け表示もその範囲だけになる。
 */
export function missingDatesInSpan(dates: Iterable<string>, periodSince: string, periodUntil: string): string[] {
  const present = Array.from(dates).filter(Boolean);
  if (!present.length || !periodSince || !periodUntil) return [];
  let min = present[0];
  let max = present[0];
  for (const d of present) {
    if (d < min) min = d;
    if (d > max) max = d;
  }
  const since = periodSince > min ? periodSince : min;
  const until = periodUntil < max ? periodUntil : max;
  return findMissingDates(present, since, until);
}

export function findMissingDates(dates: Iterable<string>, since: string, until: string): string[] {
  if (!since || !until || since > until) return [];
  const have = new Set(dates);
  const out: string[] = [];
  const p = since.split("-").map(Number);
  const d = new Date(p[0], p[1] - 1, p[2]);
  for (let i = 0; i < 4000; i++) {
    const s = fmt(d);
    if (s > until) break;
    if (!have.has(s)) out.push(s);
    d.setDate(d.getDate() + 1);
  }
  return out;
}

// ===== raw データ構築 =====
export function buildRaw(monetCsv: string[][], lmsgCsv: string[][], metaCsv: string[][]): RawAds {
  // monet: ヘッダ名でマッピング
  const mh = monetCsv[0] || [];
  const idx = (n: string) => mh.indexOf(n);
  const cDate = idx("日付"), cKubun = idx("区分"), cRegion = idx("地域"), cTenpo = idx("店舗"),
    cCamp = idx("キャンペーン名"), cAdset = idx("広告セット名"), cSpend = idx("消化額"),
    cLead = idx("リード数"), cFreq = idx("フリークエンシー"), cImpr = idx("インプレッション"), cClick = idx("クリック");
  // 広告セット名から店舗を読むときの照合先。シートの店舗欄の表記（例「堀江2nd院」）を優先し、
  // 過去行と同じ店舗行にまとまるようにする。足りない分は店舗マスタの表記で補う。
  const sheetStores = new Set<string>();
  for (let i = 1; i < monetCsv.length; i++) {
    const t = ((monetCsv[i] || [])[cTenpo] || "").trim();
    if (t) sheetStores.add(t);
  }
  const knownStores = [...Array.from(sheetStores), ...STORE_MASTER.map((s) => s.name)];
  const monet: MonetRow[] = [];
  for (let i = 1; i < monetCsv.length; i++) {
    const r = monetCsv[i];
    if (!r || r.length === 0) continue;
    const date = toYmd(r[cDate]);
    if (!date) continue;
    const camp = (r[cCamp] || "").trim();
    const adset = (r[cAdset] || "").trim();
    const { region, tenpo } = fillRegionAndStore(camp, r[cRegion] || "", r[cTenpo] || "", adset, knownStores);
    monet.push({
      date,
      kubun: (r[cKubun] || "").trim(),
      region,
      tenpo,
      camp,
      adset,
      spend: num(r[cSpend]),
      lead: num(r[cLead]),
      freq: num(r[cFreq]),
      impr: num(r[cImpr]),
      click: num(r[cClick]),
    });
  }

  // lmessage: 位置でマッピング（取得日, ボットID, ボット名, 区分, タグID, タグ名, 友だち数）
  const lmessage: LmsgRow[] = [];
  for (let i = 1; i < lmsgCsv.length; i++) {
    const r = lmsgCsv[i];
    if (!r || r.length < 7) continue;
    const date = toYmd(r[0]);
    if (!date) continue;
    lmessage.push({
      date,
      botId: (r[1] || "").trim(),
      botName: (r[2] || "").trim(),
      category: (r[3] || "").trim(),
      tagId: (r[4] || "").trim(),
      tagName: (r[5] || "").trim(),
      count: num(r[6]),
    });
  }

  // adset_meta: 位置（広告セット名, 1日予算, 最終変更日）
  const adsetMeta: Record<string, AdsetMeta> = {};
  for (let i = 1; i < metaCsv.length; i++) {
    const r = metaCsv[i];
    if (!r || !r[0]) continue;
    adsetMeta[(r[0] || "").trim()] = { dailyBudget: num(r[1]), updatedTime: toYmd(r[2]) || null };
  }

  return { monet, lmessage, adsetMeta };
}

let cached: RawAds | null = null;
let fetchPromise: Promise<RawAds> | null = null;
async function fetchRaw(): Promise<RawAds> {
  if (cached) return cached;
  if (fetchPromise) return fetchPromise;
  fetchPromise = (async () => {
    const [monetCsv, lmsgCsv, metaCsv] = await Promise.all([
      fetchSheet("monet"),
      fetchSheet("lmessage"),
      fetchSheet("adset_meta"),
    ]);
    cached = buildRaw(monetCsv, lmsgCsv, metaCsv);
    return cached;
  })();
  return fetchPromise;
}

export function useAdsData() {
  const [raw, setRaw] = useState<RawAds | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        const r = await fetchRaw();
        if (!cancelled) {
          setRaw(r);
          setError(null);
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "取得に失敗しました");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return { raw, loading, error };
}
