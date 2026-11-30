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
import { RETIRED_FROM_MASTER, STAFF_MASTER } from "@/data/staffMaster";
import { storeScopedStaffName } from "@/lib/stylistAlias";

// 退社スタッフ管理（DB連携が無いときのフォールバック）
//
// 中身は Notion「全スタッフ一覧」から生成した client/src/data/staffMaster.ts。
// ここに直接書き足さないこと。退社・在籍を直すときは Notion を編集して
// `npm run sync:staff` で再生成する。
//
// 表示名（Akiko / Mika / Yu ...）は複数店舗に重複するので、必ず store とセットで照合する。
const RETIRED_STAFF: { name: string; store: string; retiredMonth: string }[] =
  RETIRED_FROM_MASTER.map((s) => ({
    name: s.displayName,
    store: s.store,
    retiredMonth: s.retiredMonth,
  }));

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

/**
 * 退職者を本名・かなでも照合する（呼び名だけだと、ファンくるに本名で載る人がすり抜ける）。
 * 本名・かなは人ごとにほぼ一意なので店舗は問わない（異動前の店舗で調査が残る例: 尾﨑仁美）。
 */
function retiredByFullName(staffName: string, targetMonth: string): boolean | null {
  const key = aliasStaffKey(staffName);
  for (const s of RETIRED_FROM_MASTER) {
    if (aliasStaffKey(s.name) === key || aliasStaffKey(s.kana) === key) {
      return targetMonth >= s.retiredMonth;
    }
  }
  return null;
}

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

/**
 * スタッフが退社済みかどうか判定
 * DB連携マップが設定されている場合はDBデータを優先し、
 * 未設定の場合はハードコードのフォールバックを使用する。
 * @param staffName スタッフ名
 * @param storeName 店舗名（省略可）
 * @param month 対象月 "YYYY-MM"（省略時は現在月）
 * @returns 退社済みなら true
 */
export function isRetiredStaff(staffName: string, storeName?: string, month?: string): boolean {
  // 集計対象外スタッフは店舗・月・DB連携の有無に関係なく常に除外する
  if (isExcludedStaff(staffName)) return true;

  const targetMonth = month || getCurrentYearMonth();

  if (storeName) {
    const key = aliasStaffKey(staffName);
    if (OFF_ROSTER_RETIRED.some((e) => e.store === storeName.trim() && aliasStaffKey(e.name) === key)) return true;
  }
  const byFullName = retiredByFullName(staffName, targetMonth);
  if (byFullName !== null) return byFullName;

  // DB連携マップが設定されている場合はDBデータを使用
  if (dbRetiredStaffMap && dbRetiredStaffMap.size > 0) {
    // 名前は normalizeStaffKey で比較（全角/半角スペース・大小文字・エイリアスを吸収。
    // 例: DB登録「佐々木 淳」と月末報告書「佐々木　淳」のスペース違いで退社判定を
    // すり抜けていたバグへの対策 2026-07-10）
    const nameKey = aliasStaffKey(staffName);
    for (const [mapKey, entry] of Array.from(dbRetiredStaffMap.entries())) {
      const sep = mapKey.lastIndexOf("|");
      const mapName = mapKey.slice(0, sep);
      const mapStore = mapKey.slice(sep + 1);
      if (aliasStaffKey(mapName) !== nameKey) continue;
      if (storeName && mapStore.trim() !== storeName.trim()) continue;
      if (entry.status !== "retired") return false;
      if (entry.retiredMonth) return targetMonth >= entry.retiredMonth;
      return true;
    }

    // DBに登録されていない = 退社ではない
    return false;
  }

  // フォールバック: スタッフマスタを使用（比較はDB経路と同じ名寄せキー）
  const key = aliasStaffKey(staffName);
  const info = RETIRED_STAFF.find(
    (e) => aliasStaffKey(e.name) === key && (!storeName || e.store === storeName)
  );
  if (!info) return false;
  return targetMonth >= info.retiredMonth;
}

/**
 * 退職者かどうか（月を見ない）。名簿（Notion「全スタッフ一覧」の写し）で「退職」なら、
 * 退職月が空欄でも退職とみなす。管理者向けスタッフ一覧の「月末報告書なし」の行に使う
 * （2026-11-30 林さん指示「退職した人は全期間でも隠して」）。
 * 照合は isRetiredStaff と同じ：呼び名は店舗とセット、本名・かなは店舗を問わない。名簿外の退職者・DB連携も見る。
 */
export function isRetiredInRoster(staffName: string, storeName: string): boolean {
  if (isRetiredStaff(staffName, storeName, "9999-12")) return true;
  const key = aliasStaffKey(staffName);
  const store = storeName.trim();
  // 店舗を限った呼び名（lib/stylistAlias.ts STORE_SCOPED_EXCEPTIONS。例: 堀江院2nd「Akiko」＝池内 亜希子）。その店舗の名簿の人が退職なら退職
  const scoped = storeScopedStaffName(store, staffName);
  if (scoped && STAFF_MASTER.some((s) => s.name === scoped && s.store === store && s.status === "retired")) return true;
  return STAFF_MASTER.some(
    (s) =>
      s.status === "retired" &&
      ((aliasStaffKey(s.displayName) === key && s.store === store) ||
        aliasStaffKey(s.name) === key ||
        aliasStaffKey(s.kana) === key)
  );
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
  return months === "all" && isRetiredInRoster(staffName, storeName);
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
