/**
 * Design: monet Brand Identity — 水彩ブルー × コンクリートモダン
 * Page: スタッフ一覧（全店舗横断・ソート機能付き）
 * Columns: 氏名、総合点、総売上、配属店舗、雇用形態、次回予約率、NPS、稼働率
 *          （数字は全員に見せる。スタッフ向けでは総売上順・総合点順の
 *            並べ替えだけを封じる。2026-09-07 GF-MDASH-M9）
 * Feature: カード全体クリックでスタッフ個人ページへ遷移
 */
import { useState, useMemo, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { motion } from "framer-motion";
import {
  Users, Building2, AlertTriangle, Search, Store,
  ChevronRight, ArrowUpDown, ArrowUp, ArrowDown, Activity,
  Sparkles, Trophy, CircleCheck, TrendingUp
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PeriodSelector, PeriodMonthLabel, getDefaultPeriodSelection, getFilterMonths, getPeriodLabel } from "@/components/PeriodSelector";
import type { PeriodSelection } from "@/components/PeriodSelector";
import DashboardLayout from "@/components/DashboardLayout";
import { useMonthlyReport } from "@/hooks/useMonthlyReport";
import { useNpsData, filterByMonth } from "@/hooks/useNpsData";
import { groupStaffReportsByStaff } from "@/lib/staffReportMetrics";
import type { StaffReport } from "@/hooks/useMonthlyReport";
import { isNewStaff, isHiddenRetiredReportRow } from "@/lib/newBadge";
import { useStores } from "@/hooks/useStores";
import { calculateUtilizationRate, getUtilizationColor, getUtilizationLabel } from "@/lib/utilizationRate";
import { getNpsClass } from "@/lib/npsClass";
import { calculateCompositeScore, getCompositeRank } from "@/lib/compositeScore";
import type { CompositeScoreResult } from "@/lib/compositeScore";
import { npsStaffKey } from "@/lib/npsStaffMatch";
import { buildNpsFuzzyLinks, invertNpsFuzzyLinks } from "@/lib/npsFuzzyLink";
import { resolveStaffDisplayName } from "@/lib/staffDisplayName";
import { displayStoreName } from "@/lib/recruitSummary";
import { fetchPdfData, matchesStylist, normalizeStylistName } from "@/hooks/useFankuruData";
import { addFankuruSurveyOnlyRows, hideRetiredSurveyOnlyRows } from "@/lib/surveyOnlyFankuru";
import type { FankuruPdf } from "@/hooks/useFankuruData";
import { useIsEffectiveAdmin } from "@/contexts/ViewRole";
import { buildNoReportRows, isCurrentYearMonth } from "@/lib/adminNpsRows";


const formatCurrency = (n: number) => {
  return `¥${n.toLocaleString()}`;
};

const formatMonth = (m: string) => {
  const [y, mo] = m.split("-");
  return `${y}年${parseInt(mo)}月`;
};

const NPS_COLORS = {
  promoter: "#2D9C8F",
  passive: "#E5B85C",
  detractor: "#C75C5C",
};

interface StaffNpsInfo {
  totalResponses: number;
  avgScore: number;
  npsScore: number;
  promoters: number;
  passives: number;
  detractors: number;
}

type SortField = "totalSales" | "storeNormalized" | "employmentType" | "utilizationRate" | "nextReservationRate" | "npsScore" | "compositeScore";
type SortDirection = "asc" | "desc";

const SORT_LABELS: Record<SortField, string> = {
  compositeScore: "総合点",
  totalSales: "総売上",
  storeNormalized: "配属店舗",
  employmentType: "雇用形態",
  utilizationRate: "稼働率",
  nextReservationRate: "次回予約率",
  npsScore: "NPS",
};

/*
 * 消すのは「ランキング（順位付け）」だけ。数字の表記は消さない（2026-09-07 GF-MDASH-M9）。
 * 林さんの指示は2段階で確定している：
 *   ①「売上ランキング自体消したいけどね／ランキング系はスタッフのやる気がなくなるみたい」
 *   ②「ランキングを消すとは言ったけど表記を消すとは言っていません。
 *      総売上ランキング・総合点ランキングは消していいけど表記を消すとは言った覚えがない」
 * よって総売上・総合点の列は全員（スタッフビルドを含む）に出したまま、
 * スタッフビルドでは「総売上順」「総合点順」に並べ替える操作だけを塞ぐ。
 * 並べ替えができなければ表は順位表にならず、自分の数字は今までどおり見える。
 * 店舗・勤務形態・次回予約率・NPS・稼働率の並べ替えは他人との優劣ではないので残す。
 * 雇用形態別の売上(/employment)は 2026-09-01 に別の理由（人事情報）で管理者限定。
 */
/** 並び替えボタンに出す順序。スタッフ向けでは順位付けになる2項目を落とす */
function sortFieldsFor(allowSalesRanking: boolean): SortField[] {
  return allowSalesRanking
    ? ["compositeScore", "nextReservationRate", "utilizationRate", "npsScore", "totalSales", "storeNormalized", "employmentType"]
    : ["nextReservationRate", "utilizationRate", "npsScore", "storeNormalized", "employmentType"];
}

/** デスクトップ表の列幅。ヘッダ行と各行で必ず同じ定義を使う（片方だけ直すとズレる） */
const DESKTOP_GRID_COLS = "grid-cols-[minmax(0,2.5fr)_minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.8fr)_minmax(0,0.5fr)]";

/** スタッフ向け一覧（スマホ）の列幅。見出し行と各行で同じ定義を使う */
const STAFF_MOBILE_GRID_COLS = "grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.8fr)]";

/** スタッフ向けは色を数字1色に絞り、目標に届かないときだけ赤にする */
const STAFF_WARN = "text-[#C75C5C]";
const staffUtilClass = (rate: number | null) => (rate !== null && rate <= 89 ? STAFF_WARN : "text-foreground");
const staffNextResClass = (rate: number) => (rate <= 69 ? STAFF_WARN : "text-foreground");
const staffNpsClass = (score: number) => (score < 0 ? STAFF_WARN : "text-foreground");

/** NPS点数の配列から一覧用の集計を作る（推奨者9-10・中立7-8・批判者0-6） */
const summarizeNps = (scores: number[]): StaffNpsInfo => {
  const total = scores.length;
  const avg = scores.reduce((a, b) => a + b, 0) / total;
  const promoters = scores.filter((s) => s >= 9).length;
  const passives = scores.filter((s) => s >= 7 && s <= 8).length;
  const detractors = scores.filter((s) => s <= 6).length;
  const npsScore = Math.round(((promoters - detractors) / total) * 100);
  return { totalResponses: total, avgScore: Math.round(avg * 10) / 10, npsScore, promoters, passives, detractors };
};

/** Compact NPS badge for staff list */
function StaffNpsBadge({ npsInfo }: { npsInfo: StaffNpsInfo | undefined }) {
  const isAdmin = useIsEffectiveAdmin();
  if (!npsInfo || npsInfo.totalResponses === 0) {
    return <span className="text-xs text-muted-foreground">—</span>;
  }
  if (!isAdmin) {
    return (
      <span className={`font-mono-data text-sm font-bold whitespace-nowrap ${staffNpsClass(npsInfo.npsScore)}`}>
        {npsInfo.npsScore > 0 ? "+" : ""}{npsInfo.npsScore}
      </span>
    );
  }
  const npsClass = getNpsClass(npsInfo.npsScore);
  return (
    <div className="flex flex-col items-end gap-0.5">
      <span
        className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-mono-data font-bold border"
        style={{ backgroundColor: npsClass.bgColor, color: npsClass.color, borderColor: npsClass.borderColor }}
      >
        {npsInfo.npsScore > 0 ? "+" : ""}{npsInfo.npsScore}
      </span>
      <span className="text-[9px] font-medium" style={{ color: npsClass.color }}>
        {npsClass.label}
      </span>
    </div>
  );
}

/** Mobile compact NPS badge */
function StaffNpsBadgeMobile({ npsInfo }: { npsInfo: StaffNpsInfo | undefined }) {
  if (!npsInfo || npsInfo.totalResponses === 0) {
    return null;
  }
  const npsClass = getNpsClass(npsInfo.npsScore);
  return (
    <span
      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-mono-data font-bold border"
      style={{ backgroundColor: npsClass.bgColor, color: npsClass.color, borderColor: npsClass.borderColor }}
    >
      <TrendingUp className="w-2.5 h-2.5" />
      NPS {npsInfo.npsScore > 0 ? "+" : ""}{npsInfo.npsScore}
    </span>
  );
}

export default function StaffList() {
  const isAdmin = useIsEffectiveAdmin();
  const allowSalesRanking = isAdmin;
  const sortFieldsShown = sortFieldsFor(allowSalesRanking);
  const { rawData, loading, error, availableMonths: reportMonths } = useMonthlyReport();
  const { npsAliasMap } = useStores();
  const { records: npsRecords, loading: npsLoading, lastUpdated: npsLastUpdated } = useNpsData(npsAliasMap);
  const [, navigate] = useLocation();

  /**
   * 個人の実績は【月末報告書】。林さんの決定は「店舗売上＝サロンボード／個人数値＝月末報告書」で、
   * 2026-06〜09 のあいだ個人までサロンボード(stylist_flat)にしていたのは承認記録の無い変更だった
   * （fd724ae / dc932af。どちらもコミットに指示の記録が無い）。2026-09-03 の林さん指示で報告書へ戻す。
   * 数値は staffListUnsorted の時点で選択期間ぶんを合算済みなので、ここはその値を読むだけ。
   */
  const getMetrics = useMemo(() => {
    return (staff: StaffReport) => ({
      totalSales: staff.totalSales,
      totalCustomers: staff.totalCustomers,
      newCustomers: staff.newCustomers,
      returnCustomers: staff.returnCustomers,
      dataSource: "report" as const,
    });
  }, []);



  // 検索・フィルタ状態
  const [searchQuery, setSearchQuery] = useState("");
  const [filterStore, setFilterStore] = useState("all");

  // ソート状態（デフォルト: 次回予約率の降順）
  const [sortField, setSortField] = useState<SortField>("nextReservationRate");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");

  const handleSort = (field: SortField) => {
    // スタッフ向けでは売上・総合点の順位付けを行わない（呼び口が増えても塞がるよう入口で弾く）
    if (!allowSalesRanking && (field === "totalSales" || field === "compositeScore")) return;
    if (sortField === field) {
      setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      // 全てデフォルト降順
      setSortDirection("desc");
    }
  };

  const getSortIcon = (field: SortField) => {
    if (sortField !== field) return <ArrowUpDown className="w-3 h-3 text-muted-foreground/50" />;
    return sortDirection === "asc"
      ? <ArrowUp className="w-3 h-3 text-primary" />
      : <ArrowDown className="w-3 h-3 text-primary" />;
  };

  /*
   * 選べる月。月末報告書がある月に、NPS 回答がある月も加える
   * （スタッフ向け: 2026-10-05 林さん指示。報告書が出る前の月でも、NPSだけある人＝例: 高槻院 北相模ひろみ を
   * 「月末報告書 未提出」欄で見られるように。報告書が出るまでその月は全員が未提出欄に並ぶ）。
   * 管理者向けも 2026-11-30 林さん指示「当月のリアルタイム分も出して」で同じにする。
   * 当月（途中）も選べ、NPS は表示のたびにシートから読むのでその時点までの回答が出る。
   */
  const availableMonths = useMemo(() => {
    const months = new Set(reportMonths);
    for (const r of npsRecords) {
      const m = /^(\d{4})[-/](\d{1,2})/.exec(r.date ?? "");
      if (m) months.add(`${m[1]}-${m[2].padStart(2, "0")}`);
    }
    return Array.from(months).sort().reverse();
  }, [isAdmin, reportMonths, npsRecords]);

  // 期間セレクタ状態
  const [periodSelection, setPeriodSelection] = useState<PeriodSelection>(getDefaultPeriodSelection(isAdmin));

  // 期間フィルタから対象月リストを取得
  const filterMonthsResult = useMemo(
    () => getFilterMonths(periodSelection, availableMonths),
    [periodSelection, availableMonths]
  );

  /**
   * 選択期間のスタッフ一覧。1人（店舗＋名前）を1行にまとめ、
   * 数値は選択期間に入る月末報告書を【全部合算】する。
   * 従来は全期間・年間・複数月を選んでも「各スタッフの最新1月」だけを見ていたため、
   * 期間を広げても数字が単月のままだった（Manus実装時からの不具合）。
   * 同じ対象月に複数回答があるときは回答日が新しい1行だけ採用する（実データに重複あり）。
   */
  const staffListUnsorted = useMemo(() => {
    if (!rawData.length) return [];
    // 表示・並び替えは合算値を使う。コメント等は期間内で最も新しい行のものを残す
    return groupStaffReportsByStaff(rawData, filterMonthsResult).map(({ rep, metrics }) => ({
      ...rep,
      techSales: metrics.techSales,
      retailSales: metrics.retailSales,
      totalSales: metrics.totalSales,
      newCustomers: metrics.newCustomers,
      returnCustomers: metrics.returnCustomers,
      totalCustomers: metrics.totalCustomers,
      unitPrice: metrics.unitPrice,
      nextReservation: metrics.nextReservation,
      nextReservationRate: metrics.nextReservationRate,
      // 稼働率は「1ヶ月に何人こなせるか」の枠で見る指標なので月平均客数を持たせる
      avgMonthlyCustomers: metrics.avgMonthlyCustomers,
      monthCount: metrics.monthCount,
    }));
  }, [rawData, filterMonthsResult]);

  // 選択期間に入るNPS回答
  const filteredNps = useMemo(() => {
    if (filterMonthsResult === "all") return npsRecords;
    if (filterMonthsResult.length === 1) return filterByMonth(npsRecords, filterMonthsResult[0]);
    const monthSet = new Set(filterMonthsResult);
    return npsRecords.filter((r) => {
      const d = new Date(r.date);
      const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      return monthSet.has(ym);
    });
  }, [npsRecords, filterMonthsResult]);

  // 退社スタッフを除外（管理者・スタッフとも同じ。報告書の行は退職月で判定＝PR#66より前と同じ）。
  // PR#66 で入れた「退職者でもNPS回答があれば残す」は、2026-11-30 林さん指示「退職した人は全期間でも隠して」で取りやめ。
  const staffListActive = useMemo(() => {
    // 全期間だけは名簿で退職の人を退職月が空欄でも外す（lib/newBadge.ts isHiddenRetiredReportRow）
    return staffListUnsorted.filter((s) => !isHiddenRetiredReportRow(s.name, s.storeNormalized, s.reportMonth, filterMonthsResult));
  }, [staffListUnsorted, filterMonthsResult]);

  // 店舗一覧（フィルタ用）
  const [surveyOnlyStores, setSurveyOnlyStores] = useState<string[]>([]);

  /*
   * 管理者向け：月末報告書が無くても、その期間にNPS回答がある人を本表の一番下に出す
   * （2026-11-30 林さん指示「表に入れる（売上・総合点は「—」で一番下）」）。決まりは lib/adminNpsRows.ts。
   * 照合は管理者の NPS 欄と同じ「店舗＋名前」だけ。報告書の行（退職で外した人も含む）に当たらない名前だけを拾う。
   * スタッフ向けは従来の「月末報告書 未提出」欄のまま（ここは空）。
   */
  const adminNoReportAll = useMemo(() => {
    if (!isAdmin) return [] as Array<{ name: string; store: string }>;
    return buildNoReportRows(filteredNps, staffListUnsorted);
  }, [isAdmin, filteredNps, staffListUnsorted]);
  const adminNoReportStores = useMemo(
    () => Array.from(new Set(adminNoReportAll.map((e) => e.store))),
    [adminNoReportAll]
  );
  const storeList = useMemo(() => {
    const stores = new Set([...staffListActive.map((s) => s.storeNormalized), ...surveyOnlyStores, ...adminNoReportStores]);
    return Array.from(stores).sort((a, b) => a.localeCompare(b, "ja"));
  }, [staffListActive, surveyOnlyStores, adminNoReportStores]);

  // 検索・店舗フィルタ適用
  const staffFiltered = useMemo(() => {
    return staffListActive.filter((s) => {
      // 店舗フィルタ
      if (filterStore !== "all" && s.storeNormalized !== filterStore) return false;
      // 名前検索
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        // 画面はニックネーム表示なので、見えている呼び名でも氏名でも引けるようにする
        const shown = resolveStaffDisplayName(s.name, s.storeNormalized).toLowerCase();
        return (
          shown.includes(q) ||
          s.name.toLowerCase().includes(q) ||
          s.storeNormalized.toLowerCase().includes(q) ||
          displayStoreName(s.storeNormalized).toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [staffListActive, filterStore, searchQuery]);

  // NPSの引き当ては「店舗＋名前」で行う（表示名は店舗をまたいで重複するため）
  const npsKeyFor = (s: { name: string; storeNormalized: string }) =>
    npsStaffKey(s.name, s.storeNormalized);

  // スタッフごとのNPS回答点数（店舗＋名前キーごと）
  const npsScoresByKey = useMemo(() => {

    // スペース正規化＋小文字化してグルーピング（NPSシートは"Yoshie"、月末報告書は"yoshie"等の大小違いがある）。
    // キーには必ず店舗を含める。表示名は店舗をまたいで重複するため（例: Mika は堀江院=西本美華 と
    // 福島院=松野美香 の別人）、名前だけで束ねると別人の口コミが混ざる（2026-08-19 修正）。
    // キーの作り方の正本は `@/lib/npsStaffMatch`。詳細画面（StaffDetail）の絞り込みも同じ関数を通す
    // ＝ここだけ直して詳細が取り残される、という事故を止めるため（2026-09-04）。
    const grouped = new Map<string, number[]>();
    for (const r of filteredNps) {
      const staffName = r.staff?.trim();
      if (!staffName) continue;
      const k = npsStaffKey(staffName, r.storeShort);
      if (!grouped.has(k)) grouped.set(k, []);
      grouped.get(k)!.push(r.npsScore);
    }
    return grouped;
  }, [filteredNps]);

  // スタッフごとのNPS情報を計算
  const staffNpsMap = useMemo(() => {
    const map = new Map<string, StaffNpsInfo>();
    for (const [key, scores] of Array.from(npsScoresByKey.entries())) map.set(key, summarizeNps(scores));
    return map;
  }, [npsScoresByKey]);

  /*
   * 月末報告書のスタッフのNPS。報告書は本名（中村夏菜子）、NPSはニックネーム（kanako）で
   * 選ばれていることがあるため、本名と報告書 列20 のニックネームの両方で引いて合算する
   * （2026-10-03 林さん指示「月末報告書が提出され次第、照らし合わせしてニックネーム変更」）。
   */
  // 本名・ニックネームのどちらにも一致しないNPS名は、同じ店舗で候補がちょうど1人のときだけ自動でつなぐ
  // （判定の決まりは lib/npsFuzzyLink.ts。2026-10-03 林さん指示）
  const npsFuzzyLinks = useMemo(() => {
    if (isAdmin) return new Map<string, string>();
    return buildNpsFuzzyLinks(
      filteredNps.map((r) => ({ name: r.staff || "", store: r.storeShort || "" })),
      rawData.map((r) => ({ name: r.name, store: r.storeNormalized }))
    );
  }, [isAdmin, filteredNps, rawData]);
  const npsFuzzyByPerson = useMemo(() => invertNpsFuzzyLinks(npsFuzzyLinks), [npsFuzzyLinks]);

  const npsInfoFor = (s: { name: string; storeNormalized: string }): StaffNpsInfo | undefined => {
    const nameKey = npsKeyFor(s);
    if (isAdmin) return staffNpsMap.get(nameKey);
    const nickKey = npsStaffKey(resolveStaffDisplayName(s.name, s.storeNormalized), s.storeNormalized);
    const keys = Array.from(new Set([nameKey, nickKey, ...(npsFuzzyByPerson.get(nameKey) ?? [])]));
    if (keys.length === 1) return staffNpsMap.get(nameKey);
    const scores = keys.flatMap((k) => npsScoresByKey.get(k) ?? []);
    return scores.length ? summarizeNps(scores) : undefined;
  };

  /*
   * 月末報告書を出していないスタッフ（例: 2026-09 の下伊福院3名）もアンケートだけは見られるようにする
   * （2026-10-03 林さん指示「NPS・ファンくるだけ月末報告書未報告でもみれるように」）。スタッフ向けのみ。
   * 選択期間にNPS回答かファンくるPDFがあり、期間内の月末報告書のどの行にも名寄せできない人を拾う。
   * 売上・稼働率・次回予約は報告書が出所なので「—」のまま。押すと詳細ページでNPS・ファンくるが見える。
   */
  const [fankuruAllData, setFankuruAllData] = useState<Record<string, FankuruPdf[]>>({});
  useEffect(() => {
    if (isAdmin) return;
    let cancelled = false;
    fetchPdfData()
      .then((data) => { if (!cancelled) setFankuruAllData(data); })
      .catch((err) => console.warn("ファンくるデータ取得エラー:", err));
    return () => { cancelled = true; };
  }, [isAdmin]);

  const surveyOnlyStaffAll = useMemo(() => {
    if (isAdmin) return [] as Array<{ name: string; store: string; fankuruCount: number }>;
    const reported = staffListUnsorted;
    const reportedNpsKeys = new Set(reported.map((r) => npsStaffKey(r.name, r.storeNormalized)));
    // 報告書の名前は本名、NPSは呼び名のことがある（例: 岡本院 kanako）。呼び名でも突き合わせる
    for (const r of reported) reportedNpsKeys.add(npsStaffKey(resolveStaffDisplayName(r.name, r.storeNormalized), r.storeNormalized));
    const reportedNameKeys = new Set(reported.map((r) => npsStaffKey(r.name, r.storeNormalized)));
    // NPS名: 本名・呼び名の一致か、自動の名寄せ（候補ちょうど1人）で今期の報告書の人につながるか。
    // 一覧の数字（npsInfoFor）と同じ決まりにそろえる＝どちらにも出ない／両方に出る、を起こさない
    const isReportedNps = (name: string, store: string) => {
      const k = npsStaffKey(name, store);
      if (reportedNpsKeys.has(k)) return true;
      const linked = npsFuzzyLinks.get(k);
      return !!linked && reportedNameKeys.has(linked);
    };
    // ファンくる担当者名: ファンくるの照合（matchesStylist）で今期の報告書の人に当たるか
    const isReported = (name: string, store: string) =>
      reportedNpsKeys.has(npsStaffKey(name, store)) ||
      reported.some((r) => r.storeNormalized === store && matchesStylist(name, r.name, store));

    const found = new Map<string, { name: string; store: string; fankuruCount: number }>();
    for (const r of filteredNps) {
      const name = r.staff?.trim();
      if (!name || name === "選択しない") continue;
      if (isReportedNps(name, r.storeShort)) continue;
      const key = npsStaffKey(name, r.storeShort);
      if (!found.has(key)) found.set(key, { name, store: r.storeShort, fankuruCount: 0 });
    }
    // ファンくるの担当者名の分（決まりは lib/surveyOnlyFankuru.ts。福島院 miki は名簿の表示名 Mika の行にする）
    addFankuruSurveyOnlyRows(found, fankuruAllData, filterMonthsResult, isReported);
    // 退職者は名簿で退職なら（退職月が空欄でも）どの期間でも出さない（lib/surveyOnlyFankuru.ts）
    return hideRetiredSurveyOnlyRows(Array.from(found.values()))
      .sort((a, b) => a.store.localeCompare(b.store, "ja") || a.name.localeCompare(b.name, "ja"));
  }, [isAdmin, staffListUnsorted, filteredNps, fankuruAllData, filterMonthsResult, npsFuzzyLinks]);

  const surveyOnlyStaff = useMemo(() => {
    return surveyOnlyStaffAll.filter((e) => {
      if (filterStore !== "all" && e.store !== filterStore) return false;
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const shown = resolveStaffDisplayName(e.name, e.store).toLowerCase();
        return shown.includes(q) || e.name.toLowerCase().includes(q) || e.store.toLowerCase().includes(q);
      }
      return true;
    });
  }, [surveyOnlyStaffAll, filterStore, searchQuery]);

  useEffect(() => {
    const next = Array.from(new Set(surveyOnlyStaffAll.map((e) => e.store)));
    setSurveyOnlyStores((prev) => (prev.join("|") === next.join("|") ? prev : next));
  }, [surveyOnlyStaffAll]);

  const adminNoReportRows = useMemo(() => {
    return adminNoReportAll.filter((e) => {
      if (filterStore !== "all" && e.store !== filterStore) return false;
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const shown = resolveStaffDisplayName(e.name, e.store).toLowerCase();
        return shown.includes(q) || e.name.toLowerCase().includes(q) || e.store.toLowerCase().includes(q);
      }
      return true;
    });
  }, [adminNoReportAll, filterStore, searchQuery]);

  // スタッフごとの総合点スコアを計算
  const compositeScoreMap = useMemo(() => {
    const map = new Map<string, CompositeScoreResult>();
    for (const staff of staffFiltered) {
      const utilRate = calculateUtilizationRate(staff.avgMonthlyCustomers, staff.employmentType);
      const npsInfo = npsInfoFor(staff);



      const result = calculateCompositeScore({
        npsScore: npsInfo && npsInfo.totalResponses > 0 ? npsInfo.npsScore : null,
        npsResponseCount: npsInfo?.totalResponses || 0,
        nextReservationRate: staff.nextReservationRate,
        utilizationRate: utilRate,
      });
      const key = `${staff.name}__${staff.storeNormalized}`;
      map.set(key, result);
    }
    return map;
    // getMetrics を依存に入れておく理由（2026-08-19 修正の経緯）:
    // 売上・稼働率の列は描画時に毎回計算されるのに総合点だけ useMemo で固定されるため、
    // 依存が漏れると同じ行の中で総合点だけ古い値が残る。
  }, [staffFiltered, staffNpsMap, getMetrics]);

  // ソート適用
  const staffList = useMemo(() => {
    const list = [...staffFiltered];
    const dir = sortDirection === "asc" ? 1 : -1;

    list.sort((a, b) => {
      switch (sortField) {
        case "totalSales":
          return (getMetrics(a).totalSales - getMetrics(b).totalSales) * dir;
        case "storeNormalized":
          return a.storeNormalized.localeCompare(b.storeNormalized, "ja") * dir;
        case "employmentType":
          return a.employmentType.localeCompare(b.employmentType, "ja") * dir;
        case "utilizationRate": {
          const rateA = calculateUtilizationRate(a.avgMonthlyCustomers, a.employmentType) ?? -1;
          const rateB = calculateUtilizationRate(b.avgMonthlyCustomers, b.employmentType) ?? -1;
          return (rateA - rateB) * dir;
        }
        case "nextReservationRate":
          return (a.nextReservationRate - b.nextReservationRate) * dir;
        case "npsScore": {
          const npsA = npsInfoFor(a)?.npsScore ?? -999;
          const npsB = npsInfoFor(b)?.npsScore ?? -999;
          return (npsA - npsB) * dir;
        }
        case "compositeScore": {
          const scoreA = compositeScoreMap.get(`${a.name}__${a.storeNormalized}`)?.total ?? -1;
          const scoreB = compositeScoreMap.get(`${b.name}__${b.storeNormalized}`)?.total ?? -1;
          return (scoreA - scoreB) * dir;
        }
        default:
          return 0;
      }
    });
    return list;
  }, [staffFiltered, sortField, sortDirection, staffNpsMap, compositeScoreMap]);

  const monthLabel = getPeriodLabel(periodSelection);
  // 一覧に出ている人数（管理者向けは報告書なしの行を含む。スタッフ向けは adminNoReportRows が空なので従来どおり）
  const shownCount = staffList.length + adminNoReportRows.length;
  // 管理者向け：当月（途中の月）を見ているときは、何日の何時点のNPSかを出す（月末報告書はまだ無い月）
  const partialMonthNote = (() => {
    if (!isAdmin || filterMonthsResult === "all" || filterMonthsResult.length !== 1) return "";
    if (!isCurrentYearMonth(filterMonthsResult[0])) return "";
    const at = npsLastUpdated ?? new Date();
    const hh = String(at.getHours()).padStart(2, "0");
    const mm = String(at.getMinutes()).padStart(2, "0");
    return `（${at.getDate()}日 ${hh}:${mm}時点・途中）`;
  })();

  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  useEffect(() => {
    if (rawData.length > 0) setLastUpdated(new Date());
  }, [rawData]);

  const handleStaffClick = (staffName: string, storeName: string) => {
    navigate(`/staff/${encodeURIComponent(storeName)}/${encodeURIComponent(staffName)}`);
  };

  // ソートラベル表示
  const sortLabel = `${SORT_LABELS[sortField]}${sortDirection === "asc" ? "↑" : "↓"}`;


  return (
    <DashboardLayout
      breadcrumbs={[{ label: "スタッフ一覧" }]}
      lastUpdated={lastUpdated}
      loading={loading}
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-xl font-bold text-foreground flex items-center gap-2">
            <Users className="w-5 h-5 text-primary" />
            スタッフ一覧
            <PeriodMonthLabel selection={periodSelection} allMonths={availableMonths} className="text-2xl" />
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            {monthLabel}
            {partialMonthNote}
            {shownCount > 0 && ` — ${shownCount}名`}
            {shownCount < staffListUnsorted.length + adminNoReportAll.length && shownCount > 0 && ` / 全${staffListUnsorted.length + adminNoReportAll.length}名`}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {isAdmin && (
            <Link href="/">
              <span className="flex items-center gap-1 text-sm text-primary hover:text-primary/80 transition-colors cursor-pointer">
                <Building2 className="w-4 h-4" />
                店舗一覧へ
              </span>
            </Link>
          )}
          <PeriodSelector
            allMonths={availableMonths}
            selection={periodSelection}
            onChange={setPeriodSelection}
          />
        </div>
      </div>

      {/* Search & Store Filter */}
      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="スタッフ名で検索..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>
        <div className="flex items-center gap-2">
          <Store className="w-4 h-4 text-muted-foreground" />
          <Select value={filterStore} onValueChange={setFilterStore}>
            <SelectTrigger className="w-[160px] bg-white">
              <SelectValue placeholder="店舗" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全店舗</SelectItem>
              {storeList.map((s) => (
                <SelectItem key={s} value={s}>{displayStoreName(s)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Mobile Sort Controls */}
      <div className="md:hidden mb-4">
        <div className="flex items-center gap-1.5 flex-wrap">
          {sortFieldsShown.map((field) => (
            <button
              key={field}
              onClick={() => handleSort(field)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[11px] font-medium transition-colors border ${
                sortField === field
                  ? "bg-primary/10 text-primary border-primary/30"
                  : "bg-card text-muted-foreground border-border/50 hover:bg-accent/50"
              }`}
            >
              {SORT_LABELS[field]}
              {sortField === field && (
                sortDirection === "asc"
                  ? <ArrowUp className="w-3 h-3 shrink-0" />
                  : <ArrowDown className="w-3 h-3 shrink-0" />
                )}
            </button>
          ))}
        </div>
      </div>

      {/* Loading */}
      {loading && (
        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <Card key={i} className="border-border/50 animate-pulse">
              <CardContent className="p-4"><div className="h-16 bg-muted rounded" /></CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Error */}
      {error && (
        <Card className="border-red-200 bg-red-50">
          <CardContent className="p-4 text-center text-red-600 text-sm">
            データの読み込みに失敗しました: {error}
          </CardContent>
        </Card>
      )}

      {/* Empty */}
      {!loading && !error && staffList.length === 0 && surveyOnlyStaff.length === 0 && adminNoReportRows.length === 0 && (
        <Card className="border-border/50 border-dashed">
          <CardContent className="p-8 text-center text-muted-foreground">
            <Users className="w-8 h-8 mx-auto mb-2 opacity-40" />
            <p className="text-sm">
              {staffListUnsorted.length === 0
                ? "この期間のスタッフデータはありません"
                : "検索条件に一致するスタッフがいません"}
            </p>
          </CardContent>
        </Card>
      )}

      {/* Staff List */}
      {!loading && (staffList.length > 0 || adminNoReportRows.length > 0) && (
        <>
          {/* Table Header (desktop) - sticky */}
          <div className={`hidden md:grid ${DESKTOP_GRID_COLS} gap-3 items-center px-5 py-2 text-[10px] text-muted-foreground font-medium uppercase tracking-wider border-b border-border/40 mb-2 sticky top-[4rem] bg-[#FAF8F5] z-20 backdrop-blur-sm shadow-sm`}>
            <span>氏名</span>
            {/* 総合点・総売上：数字は全員に見せるが、スタッフ向けでは押しても並び替わらない見た目にする */}
            {allowSalesRanking ? (
              <span
                className="flex items-center gap-1 cursor-pointer hover:text-foreground transition-colors select-none justify-center"
                onClick={() => handleSort("compositeScore")}
              >
                総合点 {getSortIcon("compositeScore")}
              </span>
            ) : (
              <span className="flex items-center justify-center select-none">総合点</span>
            )}
            {allowSalesRanking ? (
              <span
                className="flex items-center gap-1 cursor-pointer hover:text-foreground transition-colors select-none"
                onClick={() => handleSort("totalSales")}
              >
                総売上 {getSortIcon("totalSales")}
              </span>
            ) : (
              <span className="flex items-center select-none">総売上</span>
            )}
            <span
              className="flex items-center gap-1 cursor-pointer hover:text-foreground transition-colors select-none"
              onClick={() => handleSort("storeNormalized")}
            >
              店舗 {getSortIcon("storeNormalized")}
            </span>
            <span
              className="flex items-center gap-1 cursor-pointer hover:text-foreground transition-colors select-none"
              onClick={() => handleSort("employmentType")}
            >
              勤務形態 {getSortIcon("employmentType")}
            </span>
            <span
              className="flex items-center gap-1 cursor-pointer hover:text-foreground transition-colors select-none justify-end"
              onClick={() => handleSort("nextReservationRate")}
            >
              次回予約率 {getSortIcon("nextReservationRate")}
            </span>
            <span
              className="flex items-center gap-1 cursor-pointer hover:text-foreground transition-colors select-none justify-end"
              onClick={() => handleSort("npsScore")}
            >
              NPS {getSortIcon("npsScore")}
            </span>
            <span
              className="flex items-center gap-1 cursor-pointer hover:text-foreground transition-colors select-none justify-end"
              onClick={() => handleSort("utilizationRate")}
            >
              稼働率 {getSortIcon("utilizationRate")}
            </span>
            <span />
          </div>

          {!isAdmin && (
            <div className={`md:hidden grid ${STAFF_MOBILE_GRID_COLS} gap-2 items-center px-3 pb-1.5 mb-1 text-[11px] text-muted-foreground border-b border-border/60 whitespace-nowrap`}>
              <span>氏名・売上</span>
              <span className="text-right">稼働率</span>
              <span className="text-right">次回予約</span>
              <span className="text-right">NPS</span>
            </div>
          )}

          <div className="space-y-2">
            {staffList.map((staff, i) => {
              const staffKey = `${staff.answerId}-${i}`;
              const metrics = getMetrics(staff);
              const utilRate = calculateUtilizationRate(staff.avgMonthlyCustomers, staff.employmentType);
              const npsInfo = npsInfoFor(staff);
              // 画面に出す呼び名。staff.name は照合キーなので触らない
              const shownName = resolveStaffDisplayName(staff.name, staff.storeNormalized);

              return (
                <motion.div
                  key={staffKey}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.02 * i }}
                >
                  <Card
                    className={`border-border/50 shadow-sm hover:shadow-md hover:border-primary/30 transition-all cursor-pointer group ${isAdmin ? "" : "py-0 gap-0"}`}
                    onClick={() => handleStaffClick(staff.name, staff.storeNormalized)}
                    // 照合ジョブ（NPS-L1/L2）が画面の行とNPS元シート・名簿・月末報告書を突き合わせるための印。画面の見た目は変わらない
                    data-verify-nps-row="main"
                    data-verify-name={staff.name}
                    data-verify-store={staff.storeNormalized}
                    data-verify-nps-key={npsKeyFor(staff)}
                    data-verify-nps-count={npsInfo?.totalResponses ?? 0}
                    data-verify-nps-score={npsInfo && npsInfo.totalResponses > 0 ? npsInfo.npsScore : ""}
                  >
                    <CardContent className="p-0">
                      {/* Desktop Layout */}
                      <div className={`hidden md:grid ${DESKTOP_GRID_COLS} gap-3 items-center px-5 py-3`}>
                        {/* 氏名 */}
                        <div className="flex items-center gap-3">
                          {isAdmin && (
                            <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                              <span className="text-primary font-bold text-sm">{shownName.charAt(0)}</span>
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-sm text-foreground group-hover:text-primary transition-colors truncate">{shownName}</span>
                              {isNewStaff(staff.name, staff.storeNormalized) && (
                                <span className="text-[10px] font-bold text-orange-600 bg-orange-50 border border-orange-200 rounded px-1 py-0.5 leading-none shrink-0">NEW</span>
                              )}
                            </div>
                          </div>
                        </div>
                        {/* 総合点 */}
                        {(() => {
                          const scoreKey = `${staff.name}__${staff.storeNormalized}`;
                          const scoreResult = compositeScoreMap.get(scoreKey);
                          if (!scoreResult) return <div className="text-center"><span className="text-xs text-muted-foreground">—</span></div>;
                          if (!isAdmin) {
                            return (
                              <div className="text-center">
                                <span className="font-mono-data text-sm font-bold text-foreground whitespace-nowrap">{scoreResult.total}点</span>
                              </div>
                            );
                          }
                          return (
                            <div className="flex flex-col items-center gap-0.5">
                              <span
                                className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-mono-data font-bold border"
                                style={{ backgroundColor: scoreResult.rank.bgColor, color: scoreResult.rank.color, borderColor: scoreResult.rank.borderColor }}
                              >
                                {scoreResult.total}点
                              </span>
                              <span className="text-[9px] font-medium" style={{ color: scoreResult.rank.color }}>
                                {scoreResult.rank.label}
                              </span>
                            </div>
                          );
                        })()}
                        {/* 総売上 */}
                        <div>
                          <span className="font-mono-data text-sm font-bold text-foreground">{formatCurrency(metrics.totalSales)}</span>
                        </div>
                        {/* 店舗 */}
                        <div>
                          <span className="text-xs text-muted-foreground truncate">{displayStoreName(staff.storeNormalized)}</span>
                        </div>
                        {/* 勤務形態 */}
                        <div>
                          <span className="text-xs text-muted-foreground">{staff.employmentType}</span>
                        </div>
                        {/* 次回予約率 */}
                        <div className="text-right">
                          <div className="flex flex-col items-end gap-0.5">
                            <span className={`font-mono-data text-sm font-bold whitespace-nowrap ${
                              !isAdmin ? staffNextResClass(staff.nextReservationRate) :
                              staff.nextReservationRate >= 85 ? "text-[#2D9C8F]" :
                              staff.nextReservationRate >= 70 ? "text-[#E5B85C]" :
                              "text-[#C75C5C]"
                            }`}>
                              {staff.nextReservationRate}%
                            </span>
                            {isAdmin && staff.nextReservationRate >= 85 && (
                              <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-amber-600 bg-gradient-to-r from-amber-50 to-yellow-50 border border-amber-300 rounded-full px-1.5 py-0.5 shadow-sm">
                                <Trophy className="w-2.5 h-2.5 text-amber-500" />
                                エクセレント！
                                <Sparkles className="w-2.5 h-2.5 text-amber-400" />
                              </span>
                            )}
                            {isAdmin && staff.nextReservationRate >= 70 && staff.nextReservationRate <= 84 && (
                              <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-[#E5B85C] bg-amber-50/60 border border-amber-200/60 rounded-full px-1.5 py-0.5">
                                <CircleCheck className="w-2.5 h-2.5 text-[#E5B85C]" />
                                適正
                              </span>
                            )}
                            {isAdmin && staff.nextReservationRate <= 69 && (
                              <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-red-600 bg-red-50 border border-red-200 rounded px-1.5 py-0.5">
                                <AlertTriangle className="w-2.5 h-2.5" />
                                要改善
                              </span>
                            )}
                          </div>
                        </div>
                        {/* NPS */}
                        <div className="text-right">
                          <StaffNpsBadge npsInfo={npsInfo} />
                        </div>
                        {/* 稼働率 */}
                        <div className="text-right">
                          {utilRate !== null ? (
                            <div className="flex flex-col items-end gap-0.5">
                              <span className={`font-mono-data text-sm font-bold whitespace-nowrap ${isAdmin ? getUtilizationColor(utilRate) : staffUtilClass(utilRate)}`}>
                                {utilRate}%
                              </span>
                              {isAdmin && utilRate >= 95 && (
                                <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-amber-600 bg-gradient-to-r from-amber-50 to-yellow-50 border border-amber-300 rounded-full px-1.5 py-0.5 shadow-sm">
                                  <Trophy className="w-2.5 h-2.5 text-amber-500" />
                                  エクセレント！
                                  <Sparkles className="w-2.5 h-2.5 text-amber-400" />
                                </span>
                              )}
                              {isAdmin && utilRate >= 90 && utilRate < 95 && (
                                <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-[#E5B85C] bg-amber-50/60 border border-amber-200/60 rounded-full px-1.5 py-0.5">
                                  <CircleCheck className="w-2.5 h-2.5 text-[#E5B85C]" />
                                  適正
                                </span>
                              )}
                              {isAdmin && utilRate <= 89 && (
                                <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-red-600 bg-red-50 border border-red-200 rounded px-1.5 py-0.5">
                                  <AlertTriangle className="w-2.5 h-2.5" />
                                  要改善
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </div>
                        {/* Arrow */}
                        <div className="flex justify-end">
                          <ChevronRight className="w-4 h-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                        </div>
                      </div>

                      {/* Mobile Layout（スタッフ向け）: 1行リスト。氏名・店舗・点数・売上を左に、数字3つを右に並べ、どれも改行させない */}
                      {!isAdmin && (() => {
                        const scoreResult = compositeScoreMap.get(`${staff.name}__${staff.storeNormalized}`);
                        const hasNps = !!npsInfo && npsInfo.totalResponses > 0;
                        return (
                          <div className={`md:hidden grid ${STAFF_MOBILE_GRID_COLS} gap-2 items-center px-3 py-2.5`}>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1 min-w-0">
                                <span className="font-bold text-sm text-foreground truncate whitespace-nowrap">{shownName}</span>
                                {isNewStaff(staff.name, staff.storeNormalized) && (
                                  <span className="text-[9px] font-bold text-foreground border border-border rounded px-1 py-0.5 leading-none shrink-0">NEW</span>
                                )}
                              </div>
                              <div className="text-[11px] text-muted-foreground truncate whitespace-nowrap">
                                {displayStoreName(staff.storeNormalized)}{scoreResult ? ` ${scoreResult.total}点` : ""}
                              </div>
                              <div className="font-mono-data text-[13px] font-bold text-foreground whitespace-nowrap">{formatCurrency(metrics.totalSales)}</div>
                            </div>
                            <span className={`text-right font-mono-data text-sm font-bold whitespace-nowrap ${utilRate !== null ? staffUtilClass(utilRate) : "text-muted-foreground"}`}>
                              {utilRate !== null ? `${utilRate}%` : "—"}
                            </span>
                            <span className={`text-right font-mono-data text-sm font-bold whitespace-nowrap ${staffNextResClass(staff.nextReservationRate)}`}>
                              {staff.nextReservationRate}%
                            </span>
                            <span className={`text-right font-mono-data text-sm font-bold whitespace-nowrap ${hasNps ? staffNpsClass(npsInfo!.npsScore) : "text-muted-foreground"}`}>
                              {hasNps ? `${npsInfo!.npsScore > 0 ? "+" : ""}${npsInfo!.npsScore}` : "—"}
                            </span>
                          </div>
                        );
                      })()}

                      {/* Mobile Layout（管理者向け） */}
                      <div className={`${isAdmin ? "md:hidden" : "hidden"} px-3 py-2`}>
                        <div className="flex items-start gap-2">
                          <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0 mt-0.5">
                            <span className="text-primary font-bold text-xs">{shownName.charAt(0)}</span>
                          </div>
                          <div className="flex-1 min-w-0">
                            {/* 1行目: 名前（＋管理者ビルドのみ 総合点・売上） */}
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="font-bold text-sm text-foreground group-hover:text-primary transition-colors truncate">{shownName}</span>
                                {isNewStaff(staff.name, staff.storeNormalized) && (
                                  <span className="text-[9px] font-bold text-orange-600 bg-orange-50 border border-orange-200 rounded px-1 py-0.5 leading-none shrink-0">NEW</span>
                                )}
                                {(() => {
                                  const scoreKey = `${staff.name}__${staff.storeNormalized}`;
                                  const scoreResult = compositeScoreMap.get(scoreKey);
                                  if (!scoreResult) return null;
                                  return (
                                    <span
                                      className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-mono-data font-bold border shrink-0"
                                      style={{ backgroundColor: scoreResult.rank.bgColor, color: scoreResult.rank.color, borderColor: scoreResult.rank.borderColor }}
                                    >
                                      {scoreResult.total}点
                                    </span>
                                  );
                                })()}
                              </div>
                              <div className="flex items-center gap-1 shrink-0 ml-2">
                                <span className="text-[9px] text-muted-foreground">売上</span>
                                <span className="font-mono-data text-base font-bold text-foreground">{formatCurrency(metrics.totalSales)}</span>
                                <ChevronRight className="w-4 h-4 text-muted-foreground" />
                              </div>
                            </div>
                            {/* 2行目: 店舗名 + 雇用形態 */}
                            <div className="flex items-center gap-2 mt-0.5">
                              <span className="text-[11px] text-muted-foreground flex items-center gap-1 truncate">
                                <Building2 className="w-3 h-3 shrink-0" />
                                <span className="truncate">{displayStoreName(staff.storeNormalized)}</span>
                              </span>
                              <span className="text-[10px] text-muted-foreground/70 shrink-0">{staff.employmentType}</span>
                            </div>
                            {/* 3行目: 稼働率・予約率（横並び） */}
                            <div className="flex items-start justify-between mt-1.5 gap-3">
                              {/* 左側: 稼働率・次回予約率（横並び） */}
                              <div className="flex gap-4 min-w-0 flex-wrap">
                                {/* 稼働率 */}
                                <div className="flex flex-col gap-0.5">
                                  <span className="text-[9px] text-muted-foreground leading-none">稼働率</span>
                                  <div className="flex items-center gap-1.5">
                                    {utilRate !== null ? (
                                      <>
                                        <span className={`text-sm font-mono-data font-bold ${getUtilizationColor(utilRate)}`}>
                                          {utilRate}%
                                        </span>
                                        {utilRate <= 89 ? (
                                          <span className="inline-flex items-center gap-0.5 text-[8px] font-bold text-red-600 bg-red-50 border border-red-200 rounded px-1 py-0.5 leading-none">
                                            <AlertTriangle className="w-2.5 h-2.5" />
                                            要改善
                                          </span>
                                        ) : utilRate >= 95 ? (
                                          <span className="inline-flex items-center gap-0.5 text-[8px] font-bold text-amber-600 bg-gradient-to-r from-amber-50 to-yellow-50 border border-amber-300 rounded-full px-1 py-0.5 leading-none shadow-sm">
                                            <Trophy className="w-2.5 h-2.5 text-amber-500" />
                                          </span>
                                        ) : utilRate >= 90 ? (
                                          <span className="inline-flex items-center gap-0.5 text-[8px] font-bold text-[#E5B85C] bg-amber-50/60 border border-amber-200/60 rounded-full px-1 py-0.5 leading-none">
                                            <CircleCheck className="w-2.5 h-2.5 text-[#E5B85C]" />
                                            適正
                                          </span>
                                        ) : null}
                                      </>
                                    ) : (
                                      <span className="text-sm text-muted-foreground">—</span>
                                    )}
                                  </div>
                                </div>
                                {/* 次回予約率 */}
                                <div className="flex flex-col gap-0.5">
                                  <span className="text-[9px] text-muted-foreground leading-none">次回予約</span>
                                  <div className="flex items-center gap-1.5">
                                    <span className={`text-sm font-mono-data font-bold ${
                                      staff.nextReservationRate >= 85 ? "text-[#2D9C8F]" :
                                      staff.nextReservationRate >= 70 ? "text-[#E5B85C]" :
                                      "text-[#C75C5C]"
                                    }`}>
                                      {staff.nextReservationRate}%
                                    </span>
                                    {staff.nextReservationRate <= 69 ? (
                                      <span className="inline-flex items-center gap-0.5 text-[8px] font-bold text-red-600 bg-red-50 border border-red-200 rounded px-1 py-0.5 leading-none">
                                        <AlertTriangle className="w-2.5 h-2.5" />
                                        要改善
                                      </span>
                                    ) : staff.nextReservationRate >= 85 ? (
                                      <span className="inline-flex items-center gap-0.5 text-[8px] font-bold text-amber-600 bg-gradient-to-r from-amber-50 to-yellow-50 border border-amber-300 rounded-full px-1 py-0.5 leading-none shadow-sm">
                                        <Trophy className="w-2.5 h-2.5 text-amber-500" />
                                      </span>
                                    ) : staff.nextReservationRate >= 70 ? (
                                      <span className="inline-flex items-center gap-0.5 text-[8px] font-bold text-[#E5B85C] bg-amber-50/60 border border-amber-200/60 rounded-full px-1 py-0.5 leading-none">
                                        <CircleCheck className="w-2.5 h-2.5 text-[#E5B85C]" />
                                        適正
                                      </span>
                                    ) : null}
                                  </div>
                                </div>
                              </div>

                            </div>
                            {/* NPS（モバイル） */}
                            {npsInfo && npsInfo.totalResponses > 0 && (
                              <div className="flex items-center gap-2 mt-1.5">
                                <span className="text-[9px] text-muted-foreground">NPS</span>
                                <StaffNpsBadgeMobile npsInfo={npsInfo} />
                                <span className="text-[9px] text-muted-foreground">({npsInfo.totalResponses}件)</span>
                              </div>
                            )}

                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </motion.div>
              );
            })}
            {/* 管理者向け：月末報告書が無い人（その期間にNPS回答がある人）。並び替えに関係なく一番下。報告書由来の欄は「—」 */}
            {adminNoReportRows.map((e, i) => {
              const npsInfo = staffNpsMap.get(npsStaffKey(e.name, e.store));
              const shownName = resolveStaffDisplayName(e.name, e.store);
              const dash = <span className="text-xs text-muted-foreground">—</span>;
              const openDetail = () =>
                navigate(
                  `/staff/${encodeURIComponent(e.store)}/${encodeURIComponent(e.name)}` +
                    (filterMonthsResult !== "all" && filterMonthsResult.length === 1 ? `?month=${filterMonthsResult[0]}` : "")
                );
              return (
                <motion.div
                  key={`noreport__${e.store}__${e.name}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.02 * (staffList.length + i) }}
                >
                  <Card
                    data-noreport-row=""
                    data-verify-nps-row="noreport"
                    data-verify-name={e.name}
                    data-verify-store={e.store}
                    data-verify-nps-key={npsStaffKey(e.name, e.store)}
                    data-verify-nps-count={npsInfo?.totalResponses ?? 0}
                    data-verify-nps-score={npsInfo && npsInfo.totalResponses > 0 ? npsInfo.npsScore : ""}
                    className="border-border/50 border-dashed shadow-sm hover:shadow-md hover:border-primary/30 transition-all cursor-pointer group"
                    onClick={openDetail}
                  >
                    <CardContent className="p-0">
                      <div className={`hidden md:grid ${DESKTOP_GRID_COLS} gap-3 items-center px-5 py-3`}>
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-muted flex items-center justify-center shrink-0">
                            <span className="text-muted-foreground font-bold text-sm">{shownName.charAt(0)}</span>
                          </div>
                          <div className="min-w-0">
                            <span className="font-bold text-sm text-foreground group-hover:text-primary transition-colors truncate block">{shownName}</span>
                            <span className="text-[10px] text-muted-foreground">月末報告書なし</span>
                          </div>
                        </div>
                        <div className="text-center">{dash}</div>
                        <div>{dash}</div>
                        <div><span className="text-xs text-muted-foreground truncate">{displayStoreName(e.store)}</span></div>
                        <div>{dash}</div>
                        <div className="text-right">{dash}</div>
                        <div className="text-right"><StaffNpsBadge npsInfo={npsInfo} /></div>
                        <div className="text-right">{dash}</div>
                        <div className="flex justify-end">
                          <ChevronRight className="w-4 h-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                        </div>
                      </div>
                      <div className="md:hidden px-3 py-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-bold text-sm text-foreground truncate">{shownName}</div>
                            <div className="text-[11px] text-muted-foreground truncate">{displayStoreName(e.store)}・月末報告書なし（売上・総合点 —）</div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {npsInfo && npsInfo.totalResponses > 0 ? (
                              <>
                                <StaffNpsBadgeMobile npsInfo={npsInfo} />
                                <span className="text-[9px] text-muted-foreground">({npsInfo.totalResponses}件)</span>
                              </>
                            ) : dash}
                            <ChevronRight className="w-4 h-4 text-muted-foreground" />
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </motion.div>
              );
            })}
          </div>
        </>
      )}

      {/* 月末報告書が未提出でも、アンケート（NPS・ファンくる）は見られるようにする（スタッフ向けのみ） */}
      {!loading && surveyOnlyStaff.length > 0 && (
        <div className="mt-8">
          <h2 className="text-[15px] font-bold text-foreground mb-1">月末報告書 未提出</h2>
          <p className="text-xs text-muted-foreground mb-2">アンケート（NPS・ファンくる）だけ見られます</p>
          <div className={`grid ${STAFF_MOBILE_GRID_COLS} gap-2 items-center px-3 pb-1.5 mb-1 text-[11px] text-muted-foreground border-b border-border/60 whitespace-nowrap`}>
            <span>氏名</span>
            <span className="text-right">ファンくる</span>
            <span className="text-right">NPS件数</span>
            <span className="text-right">NPS</span>
          </div>
          <div className="space-y-2">
            {surveyOnlyStaff.map((e) => {
              const npsInfo = staffNpsMap.get(npsStaffKey(e.name, e.store));
              const hasNps = !!npsInfo && npsInfo.totalResponses > 0;
              return (
                <Card
                  key={`${e.store}__${e.name}`}
                  // 照合ジョブ（NPS-L2）の印。画面の見た目は変わらない
                  data-verify-nps-row="surveyonly"
                  data-verify-name={e.name}
                  data-verify-store={e.store}
                  data-verify-nps-count={npsInfo?.totalResponses ?? 0}
                  data-verify-nps-score={hasNps ? npsInfo!.npsScore : ""}
                  data-verify-fankuru={e.fankuruCount}
                  className="border-border/50 shadow-sm hover:shadow-md hover:border-primary/30 transition-all cursor-pointer py-0 gap-0"
                  onClick={() =>
                    // 報告書の無い月（例: 10月）を見ている時は、個人ページもその月で開く（既定の先月だと空になるため）
                    navigate(
                      `/staff/${encodeURIComponent(e.store)}/${encodeURIComponent(e.name)}` +
                        (filterMonthsResult !== "all" && filterMonthsResult.length === 1 ? `?month=${filterMonthsResult[0]}` : "")
                    )
                  }
                >
                  <CardContent className="p-0">
                    <div className={`grid ${STAFF_MOBILE_GRID_COLS} gap-2 items-center px-3 py-2.5`}>
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-foreground truncate whitespace-nowrap">{resolveStaffDisplayName(e.name, e.store)}</div>
                        <div className="text-[11px] text-muted-foreground truncate whitespace-nowrap">{displayStoreName(e.store)}</div>
                      </div>
                      <span className="text-right font-mono-data text-sm font-bold whitespace-nowrap text-foreground">
                        {e.fankuruCount > 0 ? `${e.fankuruCount}件` : "—"}
                      </span>
                      <span className="text-right font-mono-data text-sm font-bold whitespace-nowrap text-foreground">
                        {hasNps ? `${npsInfo!.totalResponses}件` : "—"}
                      </span>
                      <span className={`text-right font-mono-data text-sm font-bold whitespace-nowrap ${hasNps ? staffNpsClass(npsInfo!.npsScore) : "text-muted-foreground"}`}>
                        {hasNps ? `${npsInfo!.npsScore > 0 ? "+" : ""}${npsInfo!.npsScore}` : "—"}
                      </span>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
