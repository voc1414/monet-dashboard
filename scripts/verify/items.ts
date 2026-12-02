/**
 * 照合する行。棚卸しの項目IDに合わせ、院名・タスク名はIDに入れない。並びの先頭が 01。
 *
 * 一致のルール:
 * H1 店舗数: 管理者画面の初期期間（先月・日本時間）の末日までに開店している店の件数。完全一致。店舗マスタに写しの時刻は無い。
 * G1 投稿数: 画面の写しの時刻以前で、自動公開の開始後に「公開」となった投稿の件数。整数の完全一致。
 * G2 写真数: 同じ範囲の写真の件数。整数の完全一致。
 * G3 最後の投稿: その範囲で最後に公開した投稿の時刻。日本時間の分まで一致（秒は見ない）。両方とも無しなら一致。
 * G4 最後の写真: その範囲で最後に公開した写真の時刻。日本時間の分まで一致。両方とも無しなら一致。
 * G5 状態: その範囲で計算した状態の文言。前後の空白を除いて完全一致。
 * T1 最後の記録: 写しの時刻以前の、そのタスクの最後の記録時刻。日本時間の分まで一致。両方とも無しなら一致。
 * T2 状態: その範囲で計算した状態の文言。前後の空白を除いて完全一致。
 * T3 件数・理由: その範囲で画面に出している件数と理由。件数は整数の完全一致、理由は空白を除いて完全一致。出ていなければ両方無しで一致。
 * T4 次の予定: その範囲で計算した次の予定時刻。日本時間の分まで一致。両方とも無しなら一致。
 * sync.task-snapshot: 実行記録に写しより新しい行があり、最も新しい行が写しより90分（定時30分の3回分。1回遅れても次で拾える）を超えて新しいときだけ不一致。行の中身は出さない。
 * sync.gbp-snapshot: Googleマップの公開履歴も同じ90分。写しの時刻は自動タスク画面の更新時刻。行の中身は出さない。
 *
 * R1〜R11 採用画面（/recruit）: 一致のルールは recruit.ts 冒頭。R1〜R7・R11 は全スタッフ一覧、R8〜R10 は店舗マスタの席数・理想と係数ファイルから別に計算して比べる。
 *
 * R15〜R17 採用画面の店の窓の内訳（フェーズ別・在籍の内訳・終了と数えていない人）。一致のルールは recruitDetail.ts 冒頭。
 * NPS-L1 / NPS-L2 / NPS-S1: NPS回答シート・名簿・月末報告書と、管理者・スタッフのスタッフ一覧、アンケート一覧。一致のルールは nps.ts 冒頭。
 * R18 席数・理想の保存記録。記録が無い・URL 未設定は nodata。記録 0 行は match。最後の saved と Notion の今の値。保存後に Notion で直した列は比べない。店名・値は出さない。一致のルールは idealSync.ts 冒頭。
 *
 * 画面の院一覧は11院、実行記録のタスクは6本。G は11行、T は6行。
 * 公開してよいのは、このIDと match / mismatch / nodata と時刻だけ。
 */

import { GBP_STORES, TASKS } from "@/lib/taskSummary";
import { NPS_IDS } from "./nps";
import { RECRUIT_DETAIL_IDS } from "./recruitDetail";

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

/** 採用画面。店舗ごとの行は1つの項目IDにまとめて比べる（店舗が増えてもIDは増やさない） */
export const RECRUIT_IDS = ["R1", "R2", "R3", "R4", "R5", "R6", "R7", "R8", "R9", "R10", "R11"] as const;

export const SYNC_TASK_SNAPSHOT = "sync.task-snapshot";
export const SYNC_GBP_SNAPSHOT = "sync.gbp-snapshot";

/** 定時は30分おき。1回遅れても次で拾えるので、3回分の90分を超えた新しさだけを遅れとする。 */
export const SNAPSHOT_LAG_MS = 90 * 60 * 1000;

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
  SYNC_TASK_SNAPSHOT,
  SYNC_GBP_SNAPSHOT,
  ...RECRUIT_IDS,
  ...RECRUIT_DETAIL_IDS,
  ...NPS_IDS,
  "R18",
];

export const VERIFY_GROUPS = ["H1", "G1", "G2", "G3", "G4", "G5", "T1", "T2", "T3", "T4", SYNC_TASK_SNAPSHOT, SYNC_GBP_SNAPSHOT, ...RECRUIT_IDS, ...RECRUIT_DETAIL_IDS, ...NPS_IDS, "R18"] as const;

export function groupOf(id: string): string {
  if (id.startsWith("sync.")) return id;
  return id.split(".")[0];
}
