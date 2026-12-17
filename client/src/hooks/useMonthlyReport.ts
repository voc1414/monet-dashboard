import { useState, useEffect, useMemo } from "react";
import { storeNameFromMaster } from "@/lib/storeNameFromMaster";
import { registerNewStoresFromReports, isRetiredStaff } from "@/lib/newBadge";
import { canonicalizeStaffName, useStaffAliasVersion } from "@/lib/staffNameAlias";
import { buildReportLineIdResolver, buildReportTransferNameResolver, resolveReportRosterName } from "@/lib/stylistAlias";
import { isTestReportRow } from "@/lib/testDataFilter";
import { setReportNicknames, parseReportNickname } from "@/lib/staffDisplayName";
import { resolveReportColumns, cellOf, type ReportColumnIssue, type ReportColumnKey } from "@/lib/reportColumns";

// 新モネ月末報告書 スプレッドシート
const SPREADSHEET_ID = "1DXAaFk0aLDZwXq28krOcrDSiTOwd6BeTzV-xFXbLuKI";
const GID = "505478524";
const CSV_URL = `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/export?format=csv&gid=${GID}`;

// 列インデックスはヘッダ行の設問名から実行時に解決する（@/lib/reportColumns）。
// 2026-09-12 まではここに COL = { TECH_SALES: 11, ... } と番号を直書きしていたが、
// フォームの設問を1つ増減すると以降の列が全部ズレ、型も見た目も壊れないまま
// 数字だけが静かに間違うので廃止した（台帳 GF-MDASH-M3）。

// テストデータ除外(1): 2026-04-01以前の回答を除外
// テストデータ除外(2): 名前が「テスト」の回答を除外 → @/lib/testDataFilter
const DATA_START_DATE = "2026-04-01";

export function isAfterStartDate(answerDateStr: string): boolean {
  if (!answerDateStr) return false;
  // "2026-03-31 11:41:04 pm" → "2026-03-31" を抽出
  const dateMatch = answerDateStr.trim().match(/(\d{4}-\d{2}-\d{2})/);
  if (!dateMatch) return false;
  return dateMatch[1] >= DATA_START_DATE;
}

// 店舗名の正規化マッピング（フォールバック用 — DBが利用不可の場合のみ使用）
const STORE_NAME_MAP_FALLBACK: Record<string, string> = {
  "大阪堀江院": "堀江院",
  "堀江院": "堀江院",
  "大阪堀江院2nd": "堀江院2nd",
  "堀江院2nd": "堀江院2nd",
  "大阪福島院": "福島院",
  "福島院": "福島院",
  "高槻院": "高槻院",
  "大阪高槻院": "高槻院",
  "福岡姪浜院": "姪浜院",
  "姪浜院": "姪浜院",
  "広島楽々園院": "楽々園院",
  "楽々園院": "楽々園院",
  "広島土橋院": "土橋院",
  "土橋院": "土橋院",
  "岡山下伊福院": "下伊福院",
  "下伊福院": "下伊福院",
    "兵庫岡本院": "岡本院",
    "岡本院": "岡本院",
};

// Module-level alias map that can be updated from DB
let _reportAliasMap: Record<string, string> | undefined;

export function setReportAliasMap(map: Record<string, string> | undefined) {
  _reportAliasMap = map;
}

/** 月末報告書の所属店舗（例「岡山下伊福院」）を短縮名へ畳む。export はテスト用。 */
export function normalizeStoreName(raw: string): string {
  const trimmed = raw.trim();
  // DB-based map takes priority
  if (_reportAliasMap && Object.keys(_reportAliasMap).length > 0) {
    if (_reportAliasMap[trimmed]) return _reportAliasMap[trimmed];
  }
  // Fallback to hardcoded
  return STORE_NAME_MAP_FALLBACK[trimmed] || storeNameFromMaster(trimmed) || trimmed;
}

/**
 * 「その日が属する月の前月」を "YYYY-MM" で返す（純関数・日付を持ち回らない）。
 *
 * Date#setMonth(-1) を直に使うと、提出日が月末のときに前月へ行き損ねる。
 * 例: 3/31 に setMonth(-1) すると「2/31」＝3/3 に溢れ、報告月が 2月ではなく3月になる。
 * 報告月に必要なのは年と月だけなので、日を一切通さず年月だけで計算する。
 */
function prevYearMonth(year: number, month1to12: number): string {
  const m = month1to12 - 1; // 0-based
  const d = new Date(year, m - 1, 1); // 日は必ず1日。溢れようがない
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/**
 * 回答日時から報告月を算出（-1ヶ月）。
 * 月末（3/31・5/31・7/31・10/31・12/31 など）に提出された回答が、
 * 前月ではなく当月に積まれてしまう取りこぼしを防ぐため、日は使わずに年月だけで引く。
 */
export function getReportMonth(answerDateStr: string): string {
  try {
    // "2026-03-31 11:41:04 pm" → Date
    const cleaned = answerDateStr.trim().replace(/\s+(am|pm)/i, (_, p) => ` ${p.toUpperCase()}`);
    const date = new Date(cleaned);
    if (isNaN(date.getTime())) {
      // フォールバック: 手動パース
      const parts = answerDateStr.trim().match(/(\d{4})-(\d{2})-(\d{2})\s+(\d{1,2}):(\d{2}):(\d{2})\s*(am|pm)?/i);
      if (!parts) return "";
      const [, year, month] = parts;
      return prevYearMonth(parseInt(year), parseInt(month));
    }
    return prevYearMonth(date.getFullYear(), date.getMonth() + 1);
  } catch {
    return "";
  }
}

/**
 * 数値パース（ピリオド区切り自動判定付き）
 *
 * 美容室の売上データでは、ピリオド「.」が桁区切りとして使われるケースがある。
 * 例: "406.100" → 小数点ではなく桁区切りと判定 → 406100
 *
 * 判定ルール:
 * 1. ピリオドの後にちょうど3桁の数字が続く場合 → 桁区切りと判定（例: 406.100, 1.234.567）
 * 2. ピリオドが複数ある場合 → 桁区切りと判定（例: 1.234.567）
 * 3. 結果が1000未満になる場合、ピリオドを除去した値が妥当な美容室売上範囲（5000円以上）なら桁区切りと判定
 */
function parseNumber(val: string): number {
  if (!val) return 0;
  // カンマ、￥記号、スペースを除去
  const cleaned = val.replace(/[￥,\s]/g, "").trim();
  if (!cleaned) return 0;

  // ピリオドが含まれる場合の判定
  if (cleaned.includes(".")) {
    const dotCount = (cleaned.match(/\./g) || []).length;

    // ピリオドが複数 → 確実に桁区切り（例: "1.234.567"）
    if (dotCount > 1) {
      const num = parseFloat(cleaned.replace(/\./g, ""));
      return isNaN(num) ? 0 : num;
    }

    // ピリオド1つの場合
    const parts = cleaned.split(".");
    const afterDot = parts[1];

    // ピリオド後がちょうど3桁 → 桁区切りと判定（例: "406.100" → 406100）
    if (afterDot && afterDot.length === 3) {
      const asThousandSep = parseFloat(cleaned.replace(".", ""));
      const asDecimal = parseFloat(cleaned);

      // 小数点として解釈すると1000未満になり、桁区切りとして解釈すると5000以上になる場合
      // → 桁区切りと判定（美容室の売上は通常数千円以上）
      if (asDecimal < 1000 && asThousandSep >= 5000) {
        return isNaN(asThousandSep) ? 0 : asThousandSep;
      }

      // 桁区切りとして解釈しても小さい場合はそのまま桁区切りと判定
      // （例: "5.000" → 5000, "10.500" → 10500）
      if (asThousandSep >= 1000) {
        return isNaN(asThousandSep) ? 0 : asThousandSep;
      }
    }
  }

  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

export interface StaffReport {
  answerId: string;
  answerDate: string;
  reportMonth: string; // "2026-02" 形式
  reportMonthLabel: string; // "2月" 形式
  lineUserId: string;
  name: string;
  /** L Message のシステム表示名（次回予約強化シートとの照合に使う） */
  systemName: string;
  /** 列20 のニックネーム（L Message の必須入力）。写真URL・空欄のときは "" */
  nickname: string;
  store: string;
  storeNormalized: string;
  employmentType: string;
  behaviorCheck: string;
  ruleCheck: string;
  techSales: number;
  retailSales: number;
  totalSales: number;
  newCustomers: number;
  returnCustomers: number;
  totalCustomers: number;
  unitPrice: number;
  nextReservation: number;
  nextReservationRate: number;
  reviewComment: string;
  npsComment: string;
  fankuruComment: string;
}

export interface MonthDataPoint {
  month: string;
  monthLabel: string;
  sales: number;
  techSales: number;
  retailSales: number;
  customers: number;
  newCustomers: number;
  returnCustomers: number;
  unitPrice: number;
  nextReservationRate: number;
  hasData: boolean;
}

export interface StaffMonthlyTrend {
  staffName: string;
  employmentType: string;
  data: MonthDataPoint[];
}

export interface StoreMonthlyStats {
  store: string;
  month: string;
  monthLabel: string;
  totalSales: number;
  totalTechSales: number;
  totalRetailSales: number;
  totalCustomers: number;
  totalNewCustomers: number;
  totalReturnCustomers: number;
  avgUnitPrice: number;
  totalNextReservation: number;
  nextReservationRate: number;
  staffCount: number;
  staffReports: StaffReport[];
}

export function parseCSV(text: string): string[][] {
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
      } else if (ch === "\r") {
        // skip
      } else if (ch === "\n") {
        row.push(current);
        current = "";
        rows.push(row);
        row = [];
      } else {
        current += ch;
      }
    }
  }
  if (current || row.length > 0) {
    row.push(current);
    rows.push(row);
  }
  return rows;
}

/**
 * AM/PM形式の日時文字列をDateオブジェクトに変換する。
 * 例: "2026-04-03 09:21:56 am" → Date
 */
function parseAnswerDate(dateStr: string): Date {
  if (!dateStr) return new Date(0);
  const cleaned = dateStr.trim().replace(/\s+(am|pm)/i, (_, p) => ` ${p.toUpperCase()}`);
  const d = new Date(cleaned);
  if (!isNaN(d.getTime())) return d;
  // フォールバック: 手動パース
  const parts = dateStr.trim().match(/(\d{4})-(\d{2})-(\d{2})\s+(\d{1,2}):(\d{2}):(\d{2})\s*(am|pm)?/i);
  if (!parts) return new Date(0);
  const [, year, month, day, hour, min, sec, ampm] = parts;
  let h = parseInt(hour);
  if (ampm?.toLowerCase() === "pm" && h < 12) h += 12;
  if (ampm?.toLowerCase() === "am" && h === 12) h = 0;
  return new Date(parseInt(year), parseInt(month) - 1, parseInt(day), h, parseInt(min), parseInt(sec));
}

/**
 * 同じ店舗×同じスタッフ名×同じ報告月の重複を排除し、回答日時が新しい方を残す
 * → 異なる店舗に同名スタッフがいる場合も正しく両方表示される
 * → AM/PM形式の日時をDate型に変換して正確に比較
 */
function deduplicateReports(reports: StaffReport[]): StaffReport[] {
  const map = new Map<string, StaffReport>();
  for (const r of reports) {
    const key = `${r.storeNormalized}__${r.name}__${r.reportMonth}`;
    const existing = map.get(key);
    if (!existing) {
      map.set(key, r);
    } else {
      // Date型に変換して正確に新しい方を判定
      const existingDate = parseAnswerDate(existing.answerDate);
      const newDate = parseAnswerDate(r.answerDate);
      if (newDate.getTime() > existingDate.getTime()) {
        map.set(key, r);
      }
    }
  }
  return Array.from(map.values());
}

export function useMonthlyReport() {
  const [parsedReports, setParsedReports] = useState<Array<StaffReport & { sourceLineName: string; sourceAnswererId: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // ヘッダ行から列を解決できなかったときの警告。データ点検パネルがそのまま表示する。
  const [columnIssues, setColumnIssues] = useState<ReportColumnIssue[]>([]);

  // スタッフ名の表示名を正準化（本人入力ゆれ「坂手」→「坂手芳」等）してから重複排除する。
  // 名前マッピング（DB）は非同期に届くため、aliasVersion の変化で名寄せをやり直す。
  const aliasVersion = useStaffAliasVersion();
  const rawData = useMemo(() => {
    void aliasVersion; // 依存: エイリアスマップ更新で再計算
    const resolveTransfer = buildReportTransferNameResolver(parsedReports);
    // LINE ユーザーIDが名簿（Notion「LINE ID」）の1人に当たれば、書かれた名前が違ってもその人にする。
    // 当たらない・名前でもう本人と分かるときは、今までの名前の照合に任せる。
    const resolveByLine = buildReportLineIdResolver();
    const canonicalized = parsedReports.map((row) => {
      const { sourceLineName, sourceAnswererId: _sourceAnswererId, ...report } = row;
      const byLine = resolveByLine(row);
      const alias = canonicalizeStaffName(report.name);
      const name = byLine ?? (alias !== report.name ? alias
        : resolveReportRosterName(report.name, sourceLineName, report.storeNormalized)
          ?? resolveTransfer(row) ?? report.name);
      return name === report.name ? report : { ...report, name };
    });
    const deduped = deduplicateReports(canonicalized);

    // 呼び名の解決層へ列20 のニックネームを注入する（解決順①）。
    // useEffect ではなく useMemo の中で行う: resolveStaffDisplayName は render 中に
    // 呼ばれるので、render 後に走る useEffect で注入しても初回描画が氏名のまま残り、
    // 再描画の契機も無いので画面が更新されない。
    // 正準化・重複排除の後に渡すことで、名寄せ済みの name で引けるようにする。
    setReportNicknames(
      deduped.map((r) => ({
        name: r.name,
        store: r.storeNormalized,
        nickname: r.nickname,
        answerDate: r.answerDate,
      }))
    );

    return deduped;
  }, [parsedReports, aliasVersion]);

  useEffect(() => {
    let cancelled = false;

    async function fetchData() {
      try {
        setLoading(true);
        const resp = await fetch(CSV_URL);
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const text = await resp.text();
        const rows = parseCSV(text);

        if (rows.length < 2) {
          if (!cancelled) {
            setParsedReports([]);
            setColumnIssues([]);
          }
          return;
        }

        // ヘッダ行の設問名から列を解決する。ニックネーム列だけはヘッダが空欄なので
        // 本文の中身から特定される（reportColumns.ts のコメント参照）。
        const header = rows[0];
        const body = rows.slice(1);
        const columns = resolveReportColumns(header, body);
        if (!cancelled) setColumnIssues(columns.issues);

        if (!columns.ok) {
          // 必須列が見つからない。欠けた値を 0 として集計すると売上・客数が静かに壊れるので、
          // ここで集計を止めてデータ点検パネルに出す（M3 達成条件②）。
          if (!cancelled) {
            setParsedReports([]);
            setError(null);
          }
          return;
        }

        const col = columns.index;
        const cell = (r: string[], key: ReportColumnKey) => cellOf(r, col, key);

        const dataRows = body.filter(
          (r) => r.length > columns.maxRequiredIndex && cell(r, "store").trim()
        );

        const reports = dataRows
          .filter((r) => isAfterStartDate(cell(r, "answerDate")))
          // 入社前に送信された回答1件は集計から外す。原本と将来の回答は保持する。
          .filter((r) => cell(r, "answerId").trim() !== "18364911")
          // テスト回答を除外（スプシから行を消せないため・ルールは testDataFilter.ts）
          // 判定する列も解決済みの index から渡す（列番号を直書きすると設問増減でズレる）
          .filter((r) => !isTestReportRow(r, col))
          .map((r) => {
          const techSales = parseNumber(cell(r, "techSales"));
          const retailSales = parseNumber(cell(r, "retailSales"));
          const totalSales = techSales + retailSales;
          const newCustomers = parseNumber(cell(r, "newCustomers"));
          const returnCustomers = parseNumber(cell(r, "returnCustomers"));
          const totalCustomers = newCustomers + returnCustomers;
          const unitPrice = totalCustomers > 0 ? Math.round(totalSales / totalCustomers) : 0;
          const nextReservation = parseNumber(cell(r, "nextReservation"));
          const nextReservationRate = totalCustomers > 0 ? Math.round((nextReservation / totalCustomers) * 1000) / 10 : 0;
          const reportMonth = getReportMonth(cell(r, "answerDate"));
          const monthNum = reportMonth ? parseInt(reportMonth.split("-")[1]) : 0;

          return {
            answerId: cell(r, "answerId"),
            answerDate: cell(r, "answerDate"),
            reportMonth,
            reportMonthLabel: monthNum > 0 ? `${monthNum}月` : "",
            lineUserId: cell(r, "lineUserId"),
            name: cell(r, "name"),
            sourceLineName: cell(r, "lineName"),
            sourceAnswererId: cell(r, "answererId"),
            systemName: cell(r, "systemName").trim(),
            nickname: parseReportNickname(cell(r, "nickname")),
            store: cell(r, "store").trim(),
            storeNormalized: normalizeStoreName(cell(r, "store")),
            employmentType: cell(r, "employmentType"),
            behaviorCheck: cell(r, "behaviorCheck"),
            ruleCheck: cell(r, "ruleCheck"),
            techSales,
            retailSales,
            totalSales,
            newCustomers,
            returnCustomers,
            totalCustomers,
            unitPrice,
            nextReservation,
            nextReservationRate,
            reviewComment: cell(r, "reviewComment"),
            npsComment: cell(r, "npsComment"),
            fankuruComment: cell(r, "fankuruComment"),
          };
        });

        // 新店舗自動検出: 未知の店舗名があれば自動的にNEW登録（初回検出月から6ヶ月間）
        const storeNames = Array.from(new Set(reports.map(r => r.storeNormalized).filter(Boolean)));
        registerNewStoresFromReports(storeNames);

        // 重複排除・名前正準化は rawData の useMemo 側で行う（エイリアス更新に追従するため）
        if (!cancelled) {
          setParsedReports(reports);
          setError(null);
        }
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "データ取得に失敗しました");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    fetchData();
    return () => { cancelled = true; };
  }, []);

  // 利用可能な月一覧
  const availableMonths = useMemo(() => {
    const months = new Set(rawData.map((r) => r.reportMonth).filter(Boolean));
    return Array.from(months).sort().reverse();
  }, [rawData]);

  // 店舗×月の集計
  const getStoreMonthlyStats = useMemo(() => {
    return (storeName: string, month?: string): StoreMonthlyStats | null => {
      const normalizedTarget = normalizeStoreName(storeName);
      let filtered = rawData.filter((r) => r.storeNormalized === normalizedTarget);
      if (month) {
        filtered = filtered.filter((r) => r.reportMonth === month);
      }
      // 退社スタッフを除外（退社月以降のデータを非表示）
      filtered = filtered.filter((r) => !isRetiredStaff(r.name, r.storeNormalized, r.reportMonth));
      if (filtered.length === 0) return null;

      const totalTechSales = filtered.reduce((s, r) => s + r.techSales, 0);
      const totalRetailSales = filtered.reduce((s, r) => s + r.retailSales, 0);
      const totalSales = totalTechSales + totalRetailSales;
      const totalNewCustomers = filtered.reduce((s, r) => s + r.newCustomers, 0);
      const totalReturnCustomers = filtered.reduce((s, r) => s + r.returnCustomers, 0);
      const totalCustomers = totalNewCustomers + totalReturnCustomers;
      const avgUnitPrice = totalCustomers > 0 ? Math.round(totalSales / totalCustomers) : 0;
      const totalNextReservation = filtered.reduce((s, r) => s + r.nextReservation, 0);
      const nextReservationRate = totalCustomers > 0 ? Math.round((totalNextReservation / totalCustomers) * 1000) / 10 : 0;
      const monthLabel = month ? `${parseInt(month.split("-")[1])}月` : "";

      return {
        store: normalizedTarget,
        month: month || "",
        monthLabel,
        totalSales,
        totalTechSales,
        totalRetailSales,
        totalCustomers,
        totalNewCustomers,
        totalReturnCustomers,
        avgUnitPrice,
        totalNextReservation,
        nextReservationRate,
        staffCount: filtered.length,
        staffReports: filtered,
      };
    };
  }, [rawData]);

  // 全店舗の集計（特定月）
  const getAllStoresStats = useMemo(() => {
    return (month?: string): StoreMonthlyStats[] => {
      // 退社スタッフを除外したデータから店舗名を取得
      const activeData = rawData.filter((r) => !isRetiredStaff(r.name, r.storeNormalized, r.reportMonth));
      const storeArr = Array.from(new Set(activeData.map((r) => r.storeNormalized)));
      const results: StoreMonthlyStats[] = [];
      for (const store of storeArr) {
        const stats = getStoreMonthlyStats(store, month);
        if (stats) results.push(stats);
      }
      return results.sort((a, b) => b.totalSales - a.totalSales);
    };
  }, [rawData, getStoreMonthlyStats]);

  /**
   * スタッフ別の月次トレンドデータを取得
   * 指定店舗の各スタッフについて、全月のデータを返す
   */
  const getStaffTrend = useMemo(() => {
    return (storeName: string): StaffMonthlyTrend[] => {
      const normalizedTarget = normalizeStoreName(storeName);
      // 退社スタッフを除外
      const storeData = rawData.filter((r) => r.storeNormalized === normalizedTarget && !isRetiredStaff(r.name, r.storeNormalized, r.reportMonth));
      if (storeData.length === 0) return [];

      // 全月を取得（古い順）
      const allMonths = Array.from(new Set(storeData.map((r) => r.reportMonth).filter(Boolean))).sort();

      // スタッフ名一覧
      const staffNames = Array.from(new Set(storeData.map((r) => r.name).filter(Boolean)));

      return staffNames.map((name) => {
        const staffData = storeData.filter((r) => r.name === name);
        const monthlyData: MonthDataPoint[] = allMonths.map((month) => {
          const record = staffData.find((r) => r.reportMonth === month);
          const monthNum = parseInt(month.split("-")[1]);
          return {
            month,
            monthLabel: `${monthNum}月`,
            sales: record?.totalSales || 0,
            techSales: record?.techSales || 0,
            retailSales: record?.retailSales || 0,
            customers: record ? (record.newCustomers + record.returnCustomers) : 0,
            newCustomers: record?.newCustomers || 0,
            returnCustomers: record?.returnCustomers || 0,
            unitPrice: record?.unitPrice || 0,
            nextReservationRate: record?.nextReservationRate || 0,
            hasData: !!record,
          };
        });

        return {
          staffName: name,
          employmentType: staffData[0]?.employmentType || "",
          data: monthlyData,
        };
      });
    };
  }, [rawData]);

  return {
    rawData,
    loading,
    error,
    columnIssues,
    availableMonths,
    getStoreMonthlyStats,
    getAllStoresStats,
    getStaffTrend,
  };
}
