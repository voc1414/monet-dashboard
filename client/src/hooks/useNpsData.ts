import { useState, useEffect, useCallback, useRef } from "react";
import { storeNameFromMaster } from "@/lib/storeNameFromMaster";
import { surveyStaffInStore } from "@/lib/stylistAlias";

const SPREADSHEET_ID = "1xSm2poTIeRPFviVmINdWNWmLT5d9pXXL2XzWEQsxiRU";
const SHEET_NAME = "全店舗";

export interface NpsRecord {
  no: string;
  date: string;
  storeName: string;
  storeShort: string;
  menu: string;
  staff: string;
  npsScore: number;
  priceComment: string;
  spaceComment: string;
  staffComment: string;
  finishComment: string;
  review: string;
  /** 12月以降の点数だけの行（公開集計、または前のシートに届いた回答）。日時・コメント・回答IDは持たない。 */
  aggregated?: boolean;
}

/** 回答ごとの一覧・コメント集計に使える行だけを残す（点数だけの行を除く）。 */
export function responseRecords<T extends { aggregated?: boolean }>(records: readonly T[]): T[] {
  return records.filter((r) => !r.aggregated);
}

export type NpsStaffRow = { month: string; store: string; staff: string; scores: number[] };
export type NpsStaffRelease = { version: 1; fromMonth: string; rows: NpsStaffRow[] };
const MONTH_RE = /^20\d{2}-(0[1-9]|1[0-2])$/;
const exactKeys = (o: object, keys: string[]) => Object.keys(o).length === keys.length && keys.every((k) => Object.hasOwn(o, k));
const canonicalStore = (s: string) => (s.normalize("NFKC").replace(/\s/g, "") === "堀江院2nd" ? "堀江院2nd" : s);

/** 公開されたスタッフ別集計（件数と点数だけ）を検査して読む。形が違えば null。export はテスト用。 */
export function readStaffRelease(input: unknown): NpsStaffRelease | null {
  if (!input || typeof input !== "object" || !exactKeys(input, ["version", "fromMonth", "rows"])) return null;
  const x = input as NpsStaffRelease;
  if (x.version !== 1 || !MONTH_RE.test(x.fromMonth) || !Array.isArray(x.rows) || x.rows.length > 5000) return null;
  const seen = new Set<string>();
  const rows: NpsStaffRow[] = [];
  for (const a of x.rows) {
    if (!a || typeof a !== "object" || !exactKeys(a, ["month", "store", "staff", "scores"])) return null;
    if (!MONTH_RE.test(a.month) || a.month < x.fromMonth) return null;
    if (typeof a.store !== "string" || !a.store || a.store.length > 80 || a.store !== a.store.trim() || /[<>\x00-\x1f]/.test(a.store)) return null;
    if (typeof a.staff !== "string" || a.staff.length > 40 || a.staff !== a.staff.trim() || /[<>\x00-\x1f\x7f]/.test(a.staff)) return null;
    if (!Array.isArray(a.scores) || a.scores.length !== 11 || !a.scores.every((n) => Number.isSafeInteger(n) && n >= 0 && n <= 100000)) return null;
    if (a.scores.reduce((s, n) => s + n, 0) < 1) return null;
    const store = canonicalStore(a.store);
    const k = `${a.month}\t${store}\t${a.staff}`;
    if (seen.has(k)) return null;
    seen.add(k);
    rows.push({ month: a.month, store, staff: a.staff, scores: [...a.scores] });
  }
  return { version: 1, fromMonth: x.fromMonth, rows };
}

/** 集計の行を、点数ごとに1件ずつの「点数だけの行」に開く。コメントは空。 */
export function staffReleaseRecords(release: NpsStaffRelease | null): NpsRecord[] {
  const out: NpsRecord[] = [];
  for (const r of release?.rows ?? []) {
    const date = `${r.month.replace("-", "/")}/01`;
    r.scores.forEach((n, score) => {
      for (let i = 0; i < n; i++) {
        out.push({
          no: "", date, storeName: r.store, storeShort: r.store, menu: "", staff: parseStaffChoice(r.staff),
          npsScore: score, priceComment: "", spaceComment: "", staffComment: "", finishComment: "", review: "",
          aggregated: true,
        });
      }
    });
  }
  return out;
}

const recordMonth = (date: string) => date.slice(0, 7).replace(/\//g, "-");

/** 前のシートの回答を、公開集計と同じ「点数だけの行」にする（切替月以降はコメントを画面に出さない）。 */
function scoreOnly(r: NpsRecord): NpsRecord {
  return {
    ...r, no: "", date: `${recordMonth(r.date).replace("-", "/")}/01`, menu: "",
    priceComment: "", spaceComment: "", staffComment: "", finishComment: "", review: "", aggregated: true,
  };
}

/**
 * 前のシートの回答に、公開された集計（照合済み approved と切替直後の provisional）を足す。
 * 切替月以降も前のアンケートに回答が届き続けているので、前のシートの行は捨てずに点数だけ数える
 * （2026-12 は35件。新しいシートと日付・店舗・担当・点数・メニューがすべて同じ回答は無く、二重にはならない。2026-12-25 確認）。
 * 照合（scripts/verify/nps.ts）も同じ決まり。
 */
export function mergeStaffRelease(legacy: NpsRecord[], approved: NpsStaffRelease | null, provisional: NpsStaffRelease | null): NpsRecord[] {
  if (!approved) return legacy;
  const from = approved.fromMonth;
  const kept = legacy.map((r) => (recordMonth(r.date) < from ? r : scoreOnly(r)));
  const prov = provisional && provisional.fromMonth === from ? provisional : null;
  return [...kept, ...staffReleaseRecords(approved), ...staffReleaseRecords(prov)];
}

async function fetchStaffRelease(path: string): Promise<NpsStaffRelease | null> {
  try {
    const res = await fetch(import.meta.env.BASE_URL + path, { cache: "no-store", redirect: "error" });
    if (!res.ok || !res.headers.get("content-type")?.includes("application/json")) return null;
    const body = await res.text();
    if (body.length > 500000) return null;
    return readStaffRelease(JSON.parse(body));
  } catch {
    return null;
  }
}

export interface StoreStats {
  name: string;
  shortName: string;
  totalResponses: number;
  avgScore: number;
  npsScore: number;
  promoters: number;
  passives: number;
  detractors: number;
  promoterPct: number;
  passivePct: number;
  detractorPct: number;
}

/**
 * Parse store name from NPS spreadsheet full name.
 * Uses npsAliasMap from DB if available, otherwise falls back to keyword matching.
 */
/** NPSシートのサロン名（例「monet 岡山下伊福院」）を短縮名へ畳む。export はテスト用。 */
export function parseStoreName(fullName: string, npsAliasMap?: Record<string, string>): string {
  // If we have a DB-based alias map, try to match.
  // 長いエイリアスから照合（「堀江院 2nd」が「堀江院」に先取りされ2nd分が堀江院へ誤計上されるのを防ぐ）。
  // シート側は「堀江院 2nd」とスペース入りのため、空白を除去して比較する。
  if (npsAliasMap && Object.keys(npsAliasMap).length > 0) {
    const compact = fullName.replace(/[\s　]/g, "");
    const entries = Object.entries(npsAliasMap).sort((a, b) => b[0].length - a[0].length);
    for (const [alias, storeName] of entries) {
      if (compact.includes(alias.replace(/[\s　]/g, ""))) {
        return storeName;
      }
    }
  }

  // Fallback: hardcoded patterns (for when DB is unavailable)
  if (fullName.includes("堀江院 2nd") || fullName.includes("堀江院2nd")) return "堀江院2nd";
  if (fullName.includes("堀江院")) return "堀江院";
  if (fullName.includes("福島院")) return "福島院";
  if (fullName.includes("高槻院")) return "高槻院";
  if (fullName.includes("姪浜院")) return "姪浜院";
  if (fullName.includes("楽々園院")) return "楽々園院";
  if (fullName.includes("土橋院")) return "土橋院";
  // 岡山エリア。シートの実値は「monet 岡山下伊福院」。下の汎用正規表現は
  // 「岡山下伊福院」を丸ごと拾ってしまい短縮名に落ちないため、明示的に判定する。
  if (fullName.includes("下伊福院")) return "下伊福院";
  // 兵庫エリア。シートの実値は「monet 岡本」で「院」が付かず、下の汎用正規表現に掛からない。
  if (fullName.includes("岡本")) return "岡本院";

  // 表に無い新店は、Notion の店舗一覧から畳む（「monet 岡本」のように院が無くても拾う）
  const fromMaster = storeNameFromMaster(fullName);
  if (fromMaster) return fromMaster;

  // Generic: extract 「〇〇院」pattern
  const m = fullName.match(/([一-龥ぁ-ゖァ-ヶA-Za-z0-9]+院(?:2nd)?)/);
  if (m) return m[1];
  return fullName;
}

function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let current = "";
  let inQuotes = false;
  let row: string[] = [];

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < text.length && text[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        row.push(current);
        current = "";
      } else if (ch === "\n") {
        row.push(current);
        current = "";
        if (row.length > 1) rows.push(row);
        row = [];
      } else if (ch !== "\r") {
        current += ch;
      }
    }
  }
  if (current || row.length > 0) {
    row.push(current);
    if (row.length > 1) rows.push(row);
  }
  return rows;
}

/**
 * 「スタッフ選択」の値を読む。数字だけの値（例 福島院 No.1629 の「2579」）はお客様の誤入力で
 * 誰にも紐付かないため、「選択なし」と同じ扱いにする。店舗のNPSには回答として残る（林さん指示 2026-10-02）。
 */
export function parseStaffChoice(raw: string): string {
  return /^[\s　]*[0-9０-９]+[\s　]*$/.test(raw) ? "" : raw;
}

async function fetchSheetData(npsAliasMap?: Record<string, string>): Promise<NpsRecord[]> {
  const url = `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(SHEET_NAME)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("Failed to fetch spreadsheet data");
  const text = await res.text();
  const rows = parseCSV(text);
  if (rows.length < 2) return [];
  // Skip header row
  return rows.slice(1).map((cols) => ({
    no: cols[0] || "",
    date: cols[1] || "",
    storeName: cols[2] || "",
    storeShort: parseStoreName(cols[2] || "", npsAliasMap),
    menu: cols[3] || "",
    staff: parseStaffChoice(cols[4] || ""),
    npsScore: parseInt(cols[5] || "0", 10),
    priceComment: cols[6] || "",
    spaceComment: cols[7] || "",
    staffComment: cols[8] || "",
    finishComment: cols[9] || "",
    review: cols[10] || "",
  }));
}

export function calculateStoreStats(records: NpsRecord[], storeList?: string[]): StoreStats[] {
  const storeMap = new Map<string, NpsRecord[]>();
  records.forEach((r) => {
    const existing = storeMap.get(r.storeShort) || [];
    existing.push(r);
    storeMap.set(r.storeShort, existing);
  });
  // Use provided store list or fall back to all stores found in data
  const storeOrder = storeList || Array.from(storeMap.keys());
  return storeOrder
    .filter((name) => storeMap.has(name))
    .map((shortName) => {
      const recs = storeMap.get(shortName)!;
      const total = recs.length;
      const avg = recs.reduce((s, r) => s + r.npsScore, 0) / total;
      const promoters = recs.filter((r) => r.npsScore >= 9).length;
      const passives = recs.filter((r) => r.npsScore >= 7 && r.npsScore <= 8).length;
      const detractors = recs.filter((r) => r.npsScore <= 6).length;
      const nps = Math.round(((promoters - detractors) / total) * 100);
      return {
        name: recs[0].storeName,
        shortName,
        totalResponses: total,
        avgScore: Math.round(avg * 10) / 10,
        npsScore: nps,
        promoters,
        passives,
        detractors,
        promoterPct: Math.round((promoters / total) * 100),
        passivePct: Math.round((passives / total) * 100),
        detractorPct: Math.round((detractors / total) * 100),
      };
    });
}

export function filterByMonth(records: NpsRecord[], yearMonth: string): NpsRecord[] {
  if (!yearMonth) return records;
  const slashMonth = yearMonth.replace(/-/g, "/");
  return records.filter((r) => r.date.startsWith(yearMonth) || r.date.startsWith(slashMonth));
}

export function getAvailableMonths(records: NpsRecord[]): string[] {
  const months = new Set<string>();
  records.forEach((r) => {
    if (r.date) {
      const ym = r.date.substring(0, 7).replace(/\//g, "-");
      months.add(ym);
    }
  });
  return Array.from(months).sort().reverse();
}

/**
 * useNpsData hook — fetches NPS data from spreadsheet.
 * Accepts optional npsAliasMap from useStores() to dynamically resolve store names.
 */
/**
 * 担当者名を店舗の中で名簿の人の表示名にそろえる。新しいフォームの書き方違い（Oka／岡沙紀など）で
 * 同じ人が別の行に分かれないようにする。決まらない名前はそのまま。
 */
export function withStaffInStore(records: NpsRecord[]): NpsRecord[] {
  return records.map((r) => {
    if (!r.staff) return r;
    const staff = surveyStaffInStore(r.storeShort, r.staff);
    return staff === r.staff ? r : { ...r, staff };
  });
}

export function useNpsData(npsAliasMap?: Record<string, string>) {
  const [records, setRecords] = useState<NpsRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  // 更新のときに集計だけ読めなかったら、最後に読めた集計を使う（件数が急に減って見えるのを防ぐ）
  const lastRelease = useRef<{ approved: NpsStaffRelease | null; provisional: NpsStaffRelease | null }>({ approved: null, provisional: null });

  const refresh = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [data, approved, provisional] = await Promise.all([
        fetchSheetData(npsAliasMap),
        fetchStaffRelease("nps/approved-staff.json"),
        fetchStaffRelease("nps/provisional-staff.json"),
      ]);
      lastRelease.current = {
        approved: approved ?? lastRelease.current.approved,
        provisional: provisional ?? lastRelease.current.provisional,
      };
      setRecords(withStaffInStore(mergeStaffRelease(data, lastRelease.current.approved, lastRelease.current.provisional)));
      setLastUpdated(new Date());
    } catch (e: any) {
      setError(e.message || "データの取得に失敗しました");
    } finally {
      setLoading(false);
    }
  }, [npsAliasMap]);

  useEffect(() => {
    refresh();
    const interval = setInterval(refresh, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, [refresh]);

  return { records, loading, error, lastUpdated, refresh };
}
