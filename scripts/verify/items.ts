/**
 * 照合する行。棚卸しの項目IDに合わせ、院名・タスク名はIDに入れない。並びの先頭が 01。
 *
 * 一致のルール:
 * H1 店舗数: 管理者画面の初期期間（先月・日本時間）の末日までに開店している店の件数。完全一致。
 * G1 投稿数: 自動公開の開始後に「公開」となった投稿の件数。整数の完全一致。
 * G2 写真数: 同じく写真の件数。整数の完全一致。
 * G3 最後の投稿: 最後に公開した投稿の時刻。日本時間の分まで一致（秒は見ない）。両方とも無しなら一致。
 * G4 最後の写真: 最後に公開した写真の時刻。日本時間の分まで一致。両方とも無しなら一致。
 * G5 状態: 画面の状態の文言。前後の空白を除いて完全一致。
 * T1 最後の記録: そのタスクの最後の記録時刻。日本時間の分まで一致。両方とも無しなら一致。
 * T2 状態: 画面の状態の文言。前後の空白を除いて完全一致。
 * T3 件数・理由: 画面に出している件数と理由。件数は整数の完全一致、理由は空白を除いて完全一致。出ていなければ両方無しで一致。
 * T4 次の予定: 次の予定時刻。日本時間の分まで一致。両方とも無しなら一致。
 *
 * 画面の院一覧は11院、実行記録のタスクは6本。G は11行、T は6行。
 * 公開してよいのは、このIDと match / mismatch / nodata と時刻だけ。
 */

import { GBP_STORES, TASKS } from "@/lib/taskSummary";

export const LOG_TASKS = TASKS.filter((task) => task.source === "log");

export const GBP_SLOTS = GBP_STORES.map((_, index) => slot(index));
export const TASK_SLOTS = LOG_TASKS.map((_, index) => slot(index));

/** 画面のタスク名 → 行番号。結果にはタスク名を出さない。 */
export const TASK_NAME_TO_SLOT: Record<string, string> = Object.fromEntries(
  LOG_TASKS.map((task, index) => [task.name, slot(index)]),
);

function slot(index: number): string {
  return String(index + 1).padStart(2, "0");
}

function rows(prefix: string, slots: string[]): string[] {
  return slots.map((n) => `${prefix}.${n}`);
}

export const VERIFY_ROW_IDS = [
  "H1",
  ...rows("G1", GBP_SLOTS),
  ...rows("G2", GBP_SLOTS),
  ...rows("G3", GBP_SLOTS),
  ...rows("G4", GBP_SLOTS),
  ...rows("G5", GBP_SLOTS),
  ...rows("T1", TASK_SLOTS),
  ...rows("T2", TASK_SLOTS),
  ...rows("T3", TASK_SLOTS),
  ...rows("T4", TASK_SLOTS),
];

export const VERIFY_GROUPS = ["H1", "G1", "G2", "G3", "G4", "G5", "T1", "T2", "T3", "T4"] as const;

export function groupOf(id: string): string {
  return id.split(".")[0];
}
