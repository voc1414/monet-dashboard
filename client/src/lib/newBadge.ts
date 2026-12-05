/**
 * NEW バッジ管理 — 初登場月ベースの動的システム
 *
 * 【ルール】
 * - 店舗: DB knownSince から6ヶ月以内なら「NEW」を表示（useStores.isNewStore で管理）
 * - スタッフ: 月末報告書データでの「初登場月」から3ヶ月以内なら「NEW」を表示
 * - 退社スタッフ: 退社月以降のデータを表示しない
 *
 * 【初登場月の検出方法】
 * - useMonthlyReport の rawData から、各スタッフの最も古い reportMonth を「初登場月」とする
 * - 初登場月から3ヶ月以内（当月含む）なら NEW バッジを表示
 * - 例: 初登場月が 2026-04 → 2026-04, 2026-05, 2026-06 まで NEW
 */

import { normalizeStaffKey as aliasStaffKey } from "@/lib/staffNameAlias";
import { STAFF_MASTER } from "@/data/staffMaster";
import { storeScopedStaffName } from "@/lib/stylistAlias";
import { normalizeStoreKey } from "@/lib/storeKey";

/**
 * 集計対象外スタッフ（退社とは別概念・店舗を問わず常に除外）。
 *
 * 「佐々木 淳」: 月末報告書に回答が3件あるが（最新 2026-08-04・楽々園院）、
 * monet のスタッフ名簿には存在しない。土橋院と楽々園院の両方に回答があり
 * 店舗別の RETIRED_STAFF では捕まえられないため、ここで一括除外する。
 * 林さん判断により集計から完全に除外（2026-08-18）。
 */
const EXCLUDED_STAFF: string[] = ["佐々木 淳"];

/**
 * 名簿（Notion「全スタッフ一覧」）に載っていない退職者。店舗とセットで常に除外する。
 * ファンくるPDFに氏名で残っているため、アンケート一覧に出続けていた（林さん指摘 2026-10-02）。
 * CLAUDE.md の「姪浜院 藤田は名簿外の退職者」に対応。
 */
const OFF_ROSTER_RETIRED: { name: string; store: string }[] = [
  { name: "藤田", store: "姪浜院" },
  { name: "ふじたみほ", store: "姪浜院" },
];

/** 集計対象外スタッフかどうか（店舗・月に関係なく判定） */
export function isExcludedStaff(staffName: string): boolean {
  const key = aliasStaffKey(staffName);
  return EXCLUDED_STAFF.some((n) => aliasStaffKey(n) === key);
}

/**
 * DB連携用: 退社スタッフのステータスマップ
 * useStaffStatusフックからsetRetiredStaffMapで注入される
 * key: "staffName|storeName", value: { status, retiredMonth }
 */
type RetiredStaffEntry = { status: "active" | "retired"; retiredMonth: string | null };
let dbRetiredStaffMap: Map<string, RetiredStaffEntry> | null = null;

/**
 * DB連携: 退社スタッフマップを設定する
 * useStaffStatusフックから呼ばれる
 */
export function setRetiredStaffMap(map: Map<string, RetiredStaffEntry> | null): void {
  dbRetiredStaffMap = map;
}

/**
 * DB連携: 退社スタッフマップが設定済みかどうか
 */
export function hasRetiredStaffMap(): boolean {
  return dbRetiredStaffMap !== null && dbRetiredStaffMap.size > 0;
}

/** Notion の写しを優先し、表示名は必ず店舗で限定する。 */
export function findStaffInRoster(staffName: string, storeName?: string) {
  const key = aliasStaffKey(staffName);
  if (!key) return undefined;
  const store = normalizeStoreKey(storeName ?? "");
  const scoped = storeName ? storeScopedStaffName(storeName, staffName) : undefined;
  if (scoped) {
    const match = STAFF_MASTER.find(s => s.name === scoped && normalizeStoreKey(s.store) === store);
    if (match) return match;
  }
  const choose = (list: typeof STAFF_MASTER) => list.length === 1 ? list[0] : undefined;
  const identity = (s: (typeof STAFF_MASTER)[number]) => aliasStaffKey(s.name) === key || aliasStaffKey(s.kana) === key;
  if (store) {
    const local = STAFF_MASTER.filter(s => normalizeStoreKey(s.store) === store);
    const matches = local.filter(s => identity(s) || aliasStaffKey(s.displayName) === key);
    if (matches.length) return choose(matches);
  }
  // 本名またはかななら異動前の記録も照合する。店舗の異なる表示名だけでは判定しない。
  return choose(STAFF_MASTER.filter(identity));
}

function retirementRecord(staffName: string, storeName?: string): RetiredStaffEntry | null {
  const fromNotion = findStaffInRoster(staffName, storeName);
  if (fromNotion) return fromNotion;
  const key = aliasStaffKey(staffName);
  const store = normalizeStoreKey(storeName ?? "");
  const old = Array.from(dbRetiredStaffMap ?? []).filter(([mapKey]) => {
    const sep = mapKey.lastIndexOf("|");
    return aliasStaffKey(mapKey.slice(0, sep)) === key && (!store || normalizeStoreKey(mapKey.slice(sep + 1)) === store);
  });
  return old.length === 1 ? old[0][1] : null;
}

function alwaysExcluded(staffName: string, storeName?: string): boolean {
  const key = aliasStaffKey(staffName);
  return isExcludedStaff(staffName) || OFF_ROSTER_RETIRED.some(e =>
    normalizeStoreKey(e.store) === normalizeStoreKey(storeName ?? "") && aliasStaffKey(e.name) === key);
}

/** 月別の集計では退職月が不明なら保留し、過去の数値を落とさない。 */
export function isRetiredStaff(staffName: string, storeName?: string, month?: string): boolean {
  if (alwaysExcluded(staffName, storeName)) return true;
  const record = retirementRecord(staffName, storeName);
  if (record?.status !== "retired") return false;
  const target = month || getCurrentYearMonth();
  return !!record.retiredMonth && /^\d{4}-(0[1-9]|1[0-2])$/.test(record.retiredMonth) && target >= record.retiredMonth;
}

/** 現役名簿・全期間のスタッフ一覧は退職月を待たず、確定した退職者を外す。 */
export function isRetiredInRoster(staffName: string, storeName: string): boolean {
  return alwaysExcluded(staffName, storeName) || retirementRecord(staffName, storeName)?.status === "retired";
}

// Optional display exclusions for shared summaries; do not record a reason or personnel status here.
const SUMMARY_OMISSIONS = new Set(["堀江院2nd|坂手芳"]);
export function isHiddenInPublicSummary(staffName: string, storeName: string): boolean {
  const known = findStaffInRoster(staffName, storeName);
  if (!known || normalizeStoreKey(known.store) !== normalizeStoreKey(storeName)) return false;
  return SUMMARY_OMISSIONS.has(`${known.store}|${known.name.replace(/[\s　]/g, "")}`);
}

/**
 * 月末報告書の行（スタッフ一覧の本表・店舗詳細のスタッフ・雇用形態別ランキング）を退職で外すか。
 * 各月・複数月は今までどおり退職月で判定する（退職前の月は残す）。
 * 全期間だけは、名簿で「退職」の人を退職月が空欄でも外す（2026-11-30 林さん指示「退職した人は全期間でも隠して」）。
 * @param months 選択期間の月リスト（"all" = 全期間）
 */
export function isHiddenRetiredReportRow(
  staffName: string,
  storeName: string,
  reportMonth: string,
  months: string[] | "all"
): boolean {
  if (isRetiredStaff(staffName, storeName, reportMonth)) return true;
  return months === "all" && (isRetiredInRoster(staffName, storeName) || isHiddenInPublicSummary(staffName, storeName));
}

/**
 * 現在の年月を "YYYY-MM" 形式で取得
 */
function getCurrentYearMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

/**
 * 指定月から N ヶ月後の "YYYY-MM" を計算
 */
function addMonths(yearMonth: string, months: number): string {
  const [y, m] = yearMonth.split("-").map(Number);
  const d = new Date(y, m - 1 + months, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

// ============================================================
// スタッフ初登場月マップ（module-level で保持）
// key: "staffName|storeName" (スペース除去・小文字正規化), value: 初登場月 "YYYY-MM"
// ============================================================
let _staffFirstAppearanceMap: Map<string, string> | null = null;

/**
 * スタッフ初登場月マップを設定する
 * StoreDataProvider等から呼ばれる
 */
export function setStaffFirstAppearanceMap(map: Map<string, string> | null): void {
  _staffFirstAppearanceMap = map;
}

/**
 * スタッフ初登場月マップが設定済みかどうか
 */
export function hasStaffFirstAppearanceMap(): boolean {
  return _staffFirstAppearanceMap !== null && _staffFirstAppearanceMap.size > 0;
}

/**
 * スタッフ名を正規化（スペース除去・小文字化）
 */
function normalizeStaffKey(staffName: string, storeName: string): string {
  const name = staffName.replace(/\s/g, "").toLowerCase();
  const store = storeName.replace(/\s/g, "").toLowerCase();
  return `${name}|${store}`;
}

/**
 * スタッフが NEW かどうか判定
 *
 * 月末報告書データでの「初登場月」から3ヶ月以内（当月含む）なら NEW を返す。
 * 例: 初登場月が 2026-04 → 2026-04, 2026-05, 2026-06 まで NEW
 *
 * @param staffName スタッフ名
 * @param storeName 店舗名
 * @returns NEW なら true
 */
export function isNewStaff(staffName: string, storeName: string): boolean {
  if (!_staffFirstAppearanceMap || _staffFirstAppearanceMap.size === 0) {
    return false;
  }

  const key = normalizeStaffKey(staffName, storeName);
  const firstMonth = _staffFirstAppearanceMap.get(key);
  if (!firstMonth) return false;

  const current = getCurrentYearMonth();
  // 初登場月から3ヶ月後の末日まで NEW（初登場月を含めて3ヶ月間）
  // 例: firstMonth = "2026-04" → expiry = "2026-06"
  const expiry = addMonths(firstMonth, 2); // 0,1,2 = 3ヶ月間
  return current <= expiry;
}

/**
 * 月末報告書の rawData からスタッフ初登場月マップを構築する
 * 各スタッフの最も古い reportMonth を「初登場月」とする
 *
 * 【重要】データの最古月と初登場月が一致するスタッフは、
 * 「データ開始前から在籍」とみなし、マップから除外する。
 * これにより、既存スタッフが誤ってNEW判定されることを防ぐ。
 *
 * @param reports 月末報告書データ配列
 * @returns Map<normalizedKey, firstMonth>
 */
export function buildStaffFirstAppearanceMap(
  reports: Array<{ name: string; storeNormalized: string; reportMonth: string }>
): Map<string, string> {
  const map = new Map<string, string>();

  // データ全体の最古月を特定
  let dataOldestMonth: string | null = null;
  for (const r of reports) {
    if (!r.reportMonth) continue;
    if (!dataOldestMonth || r.reportMonth < dataOldestMonth) {
      dataOldestMonth = r.reportMonth;
    }
  }

  for (const r of reports) {
    if (!r.name || !r.storeNormalized || !r.reportMonth) continue;

    const key = normalizeStaffKey(r.name, r.storeNormalized);
    const existing = map.get(key);

    if (!existing || r.reportMonth < existing) {
      map.set(key, r.reportMonth);
    }
  }

  // 初登場月がデータ最古月と一致するスタッフを除外
  // （データ開始前から在籍していた可能性が高いため）
  if (dataOldestMonth) {
    for (const [key, firstMonth] of Array.from(map.entries())) {
      if (firstMonth === dataOldestMonth) {
        map.delete(key);
      }
    }
  }

  return map;
}

/**
 * 初登場月マップのキーを外から作るための公開版（純関数）。
 * 正規化ルール（スペース除去・小文字化・"名前|店舗"）を必ずここ経由でそろえる。
 */
export function staffFirstAppearanceKey(staffName: string, storeName: string): string {
  return normalizeStaffKey(staffName, storeName);
}

/**
 * 指定した月が、そのスタッフの「入社◯ヶ月以内」に当たるかを判定する（純関数）。
 *
 * isNewStaff() が「今この人は新人か」（現在月で判定・バッジ用）なのに対し、
 * こちらは「その月はその人の入社◯ヶ月以内だったか」を月ごとに判定する。
 * 期間を選んで過去も集計する画面（雇用形態別の売上）では、人単位で丸ごと落とすと
 * 去年の立ち上がり月が平均に残ってしまうため、レコード（人×月）単位で判定する。
 *
 * 「入社日」はダッシュボードのデータに存在しない（Notion から同期するのは
 * 名前・表示名・店舗・在籍状態・退職月 の5項目のみ）。よって NEW バッジと同じ
 * 「月末報告書での初登場月」を入社月の代わりに使う。
 * buildStaffFirstAppearanceMap がデータ最古月＝初登場月の人（データ開始前から在籍）を
 * あらかじめ落としているので、古株が新人扱いになることはない。
 *
 * @param firstAppearanceMap buildStaffFirstAppearanceMap の戻り値
 * @param staffName スタッフ名
 * @param storeName 店舗名（表示名は店舗をまたいで重複するので必須）
 * @param targetMonth 判定したい月 "YYYY-MM"
 * @param windowMonths 何ヶ月以内を対象にするか（既定 3＝初登場月を含めて3ヶ月間）
 */
export function isWithinFirstMonthsOfJoining(
  firstAppearanceMap: Map<string, string> | null | undefined,
  staffName: string,
  storeName: string,
  targetMonth: string,
  windowMonths: number = 3,
): boolean {
  if (!firstAppearanceMap || firstAppearanceMap.size === 0) return false;
  if (!targetMonth) return false;

  const firstMonth = firstAppearanceMap.get(normalizeStaffKey(staffName, storeName));
  if (!firstMonth) return false;

  // 初登場月より前の月は判定対象にしない（そもそもデータが無い）
  if (targetMonth < firstMonth) return false;
  // 初登場月を含めて windowMonths ヶ月間（既定なら 0,1,2 の3ヶ月）
  return targetMonth <= addMonths(firstMonth, windowMonths - 1);
}

// ============================================================
// 店舗NEW判定（レガシー互換 — useStores.isNewStore に移行済みだが一部で参照あり）
// ============================================================

// 店舗ごとのNEW終了月（この月の末日まで表示）
const STORE_NEW_EXPIRY: Record<string, string> = {
  "高槻院": "2026-08",
  "福島院": "2026-08",
  "堀江院2nd": "2026-05",
};

// 既知の店舗一覧
const KNOWN_STORES = new Set([
  "堀江院",
  "堀江院2nd",
  "姪浜院",
  "楽々園院",
  "福島院",
  "高槻院",
  "広島土橋院",
]);

// 動的に検出された新店舗のキャッシュ
const dynamicNewStores = new Map<string, string>();

/**
 * 店舗が NEW かどうか判定
 */
export function isNewStore(storeName: string): boolean {
  const current = getCurrentYearMonth();

  const expiry = STORE_NEW_EXPIRY[storeName];
  if (expiry) {
    return current <= expiry;
  }

  const firstSeen = dynamicNewStores.get(storeName);
  if (firstSeen) {
    const dynamicExpiry = addMonths(firstSeen, 6);
    return current <= dynamicExpiry;
  }

  return false;
}

/**
 * 月末報告書のデータから未知の店舗を検出し、動的にNEW登録する
 */
export function registerNewStoresFromReports(storeNames: string[]): void {
  const current = getCurrentYearMonth();
  for (const name of storeNames) {
    if (!name) continue;
    if (!KNOWN_STORES.has(name) && !STORE_NEW_EXPIRY[name] && !dynamicNewStores.has(name)) {
      dynamicNewStores.set(name, current);
      console.log(`[newBadge] 新店舗を自動検出: ${name} (${current}から6ヶ月間NEW)`);
    }
  }
}

/**
 * 動的に検出された新店舗の一覧を取得（デバッグ用）
 */
export function getDynamicNewStores(): Map<string, string> {
  return new Map(dynamicNewStores);
}
