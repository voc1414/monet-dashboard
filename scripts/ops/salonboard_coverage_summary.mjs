import { STORE_MASTER } from "../../client/src/data/storeMaster.ts";

const names = new Set(STORE_MASTER.map((s) => s.name));
const notices = new Map([
  ["not_due", ["まだ判定時刻前", "予定時刻以降に再確認してください。"]],
  ["all_confirmed_closed", ["対象院はすべて確認済みの休業", "未確認の欠損はありません。"]],
  ["coverage_complete", ["前日分の客数に欠けはありません", "会計明細の取得・売上の照合とは別の判定です。"]],
  ["partial_coverage", ["一部の院に前日分の客数行がありません", "行がないだけでは、売上欠落・売上0円・休業のいずれも確定しません。会計CSVと取得状況を照合してください。"]],
  ["missing_target_date", ["前日分の客数行がありません", "まず取得・反映の状況と対象日を確認してください。売上0円や休業として扱いません。"]],
  ["source_unavailable", ["客数表の取得または検査ができませんでした", "接続・応答形式・検査ログを確認してください。売上欠落とは未判定です。"]],
  ["data_quality_review", ["客数表に重複または不正な行があります", "原本は変更せず入力の値と形式を確認してください。"]],
  ["authentication_required", ["取得に必要な認証の確認が必要です", "権限のある担当者が公式画面で確認してください。"]],
]);
const verdicts = {
  no_sales: "会計0件の日（月の純売上が、売上明細の合計と公式の月別集計で一致）",
  sales_differ: "取り漏れの疑い（月の純売上が、売上明細の合計と公式の月別集計で違う）",
  unverified: "未確認（月の純売上を比べられなかった）",
};
export function coverageSummary(result) {
  const [label, detail] = notices.get(result?.status) ?? ["客数表の判定に要確認", "詳細ログと入力を確認してください。"];
  const expectedDate = /^\d{4}-\d{2}-\d{2}$/.test(result?.expected_date ?? "") ? result.expected_date : "未確定";
  const count = x => Number.isSafeInteger(x) && x >= 0;
  const coverage = count(result?.covered_store_count) && count(result?.expected_store_count)
    ? `\n- 客数行のある院：${result.covered_store_count} / ${result.expected_store_count}`
    : "";
  // 店名は公開リポジトリの店舗マスタにある名前だけを出す（元の表の文字はそのまま出さない）
  const missing = (Array.isArray(result?.missing_stores) ? result.missing_stores : [])
    .filter(m => names.has(m?.store) && Object.hasOwn(verdicts, m?.verdict))
    .map(m => `\n- 行のない院：${m.store}…${verdicts[m.verdict]}`).join("");
  return `## 日次客数の照合（売上金額の検査ではありません）\n\n- 対象日：${expectedDate}\n- 判定：${label}${coverage}${missing}\n\n${detail}\n`;
}
