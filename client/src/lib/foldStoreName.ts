/**
 * 生の店舗名を、渡した店名の一覧で短縮名に畳む（読み込む相手を持たない部分だけ）。
 * 画面は storeNameFromMaster.ts 経由で使う。GitHub Actions の客数の点検（scripts/ops）は
 * "@/" の読み替えなしで動くので、ここを直接読む。畳み方をここ1か所にそろえるために分けた。
 */
const compact = (s: string) => (s || "").replace(/[\s　]/g, "");

/**
 * 旧表記 → 正式な店舗名。データ源（GBP履歴・広告セット名・サロンボードなど）に旧表記が残っていても拾う。
 * 2026-12-07 林さん「本通院ではなく本通り院」。
 */
export const LEGACY_STORE_NAMES: Record<string, string> = { 本通院: "本通り院" };

/** 渡した店名の一覧で短縮名に畳む。長い名前を先に見る */
export function foldStoreName(raw: string, stores: readonly { name: string }[]): string | null {
  const c = compact(raw);
  if (!c) return null;
  const full = stores
    .map((s) => ({ key: compact(s.name), name: s.name }))
    .sort((a, b) => b.key.length - a.key.length);
  // 「院」を外した地名だけでも照合する（NPS は「monet 岡本」のように院が付かない）。
  // 2文字未満の地名は誤爆しやすいので使わない。最初の「院」だけ外す。
  const stem = stores
    .map((s) => ({ key: compact(s.name).replace(/院/, ""), name: s.name }))
    .filter((s) => s.key.length >= 2)
    .sort((a, b) => b.key.length - a.key.length);
  for (const s of full) if (c.includes(s.key)) return s.name;
  for (const s of stem) if (c.includes(s.key)) return s.name;
  for (const [legacy, name] of Object.entries(LEGACY_STORE_NAMES)) {
    if (c.includes(legacy) && stores.some((s) => s.name === name)) return name;
  }
  return null;
}
