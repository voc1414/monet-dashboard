/**
 * 管理者向けスタッフ一覧：月末報告書が無くても、その期間にNPS回答がある人を本表に出す
 * （2026-11-30 林さん指示「表に入れる（売上・総合点は「—」で一番下）」「当月のリアルタイム分も出して」）。
 *
 * 照合は管理者の一覧の NPS 欄と同じ「店舗＋名前」（npsStaffKey）だけ。名寄せ（呼び名・自動の名寄せ）は
 * 足さない＝照合を緩めない。報告書の行のキーに当たらないNPS名だけを拾うので、
 *   - 1件の回答が「報告書の行」と「報告書なしの行」の両方に数えられることはない
 *   - 回答（担当者あり）がどちらにも出ない、ということもない
 * 退職者（名簿で退職。退職月が空欄でも退職）は、全期間を含むどの期間でも出さない
 * （2026-11-30 林さん指示「退職した人は全期間でも隠して」）。集計対象外（isExcludedStaff）の人も出さない。
 */
import { npsStaffKey } from "@/lib/npsStaffMatch";
import { isExcludedStaff, isRetiredInRoster } from "@/lib/newBadge";

export interface NpsNameRecord {
  staff?: string;
  storeShort?: string;
}

export interface NoReportRow {
  name: string;
  store: string;
}

/** 担当者を選ばなかった回答（誰にも結び付かない） */
export const isNoStaffChoice = (name: string | undefined): boolean => {
  const t = (name ?? "").trim();
  return !t || t === "選択しない";
};

/** 期間内のNPS回答に出てくる「店舗＋名前」キーの集合 */
export function npsKeysOf(records: NpsNameRecord[]): Set<string> {
  const keys = new Set<string>();
  for (const r of records) {
    if (isNoStaffChoice(r.staff)) continue;
    keys.add(npsStaffKey(r.staff!.trim(), r.storeShort || ""));
  }
  return keys;
}

/**
 * 報告書の行（店舗＋名前）に当たらないNPS名を、1人1行で返す。並びは店舗→名前。
 * @param records 選択期間のNPS回答
 * @param reported 選択期間の月末報告書の人（退職で一覧から外した人も含めて渡す）
 */
export function buildNoReportRows(
  records: NpsNameRecord[],
  reported: Array<{ name: string; storeNormalized: string }>
): NoReportRow[] {
  const reportedKeys = new Set(reported.map((r) => npsStaffKey(r.name, r.storeNormalized)));
  const found = new Map<string, NoReportRow>();
  for (const r of records) {
    if (isNoStaffChoice(r.staff)) continue;
    const name = r.staff!.trim();
    const store = r.storeShort || "";
    const key = npsStaffKey(name, store);
    if (reportedKeys.has(key) || found.has(key)) continue;
    if (isExcludedStaff(name)) continue;
    if (isRetiredInRoster(name, store)) continue;
    found.set(key, { name, store });
  }
  return Array.from(found.values()).sort(
    (a, b) => a.store.localeCompare(b.store, "ja") || a.name.localeCompare(b.name, "ja")
  );
}

/** "YYYY-MM" が今月か（当月＝途中の月の表示に使う） */
export function isCurrentYearMonth(ym: string, now: Date = new Date()): boolean {
  return ym === `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}
