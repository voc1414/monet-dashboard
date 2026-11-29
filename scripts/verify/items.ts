/**
 * 照合する項目。画面に出ている Notion の写しだけ。
 * 店舗マスタ → 店舗一覧。自動タスク実行記録 → 自動タスク。GBP公開履歴 → 自動タスク内の Googleマップ。
 * スタッフマスタは退社判定の裏側で、画面の独立した数字ではないので対象にしない。
 * 公開する結果に入れてよいのは、この id と match / mismatch / nodata だけ。
 */

export const VERIFY_ITEMS = [
  { id: "store.open-count", screen: "店舗一覧" },
  { id: "store.area-count", screen: "店舗一覧" },
  { id: "store.open-set", screen: "店舗一覧" },
  { id: "task.hpb-draft", screen: "自動タスク" },
  { id: "task.salonboard", screen: "自動タスク" },
  { id: "task.gbp", screen: "自動タスク" },
  { id: "task.lmessage", screen: "自動タスク" },
  { id: "task.blog", screen: "自動タスク" },
  { id: "task.reviews", screen: "自動タスク" },
  { id: "task.hpb-book", screen: "自動タスク" },
  { id: "gbp.store-lamps", screen: "自動タスク（Googleマップ）" },
] as const;

export type VerifyItemId = (typeof VERIFY_ITEMS)[number]["id"];

/** 画面のタスク名 → 項目ID。結果にはタスク名を出さない。 */
export const TASK_NAME_TO_ID: Record<string, VerifyItemId> = {
  "HPBブログ 原稿づくり": "task.hpb-draft",
  "サロンボード取得": "task.salonboard",
  "Googleマップ（GBP）": "task.gbp",
  "L Message集計": "task.lmessage",
  "ブログ公開": "task.blog",
  "口コミ返信": "task.reviews",
  "HPBブログ 予約登録": "task.hpb-book",
};

export const TASK_ITEM_IDS = VERIFY_ITEMS.map((i) => i.id).filter((id) => id.startsWith("task."));
