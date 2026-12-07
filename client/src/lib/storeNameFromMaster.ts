/**
 * 店舗マスタ（Notion「DB_monet店舗一覧」の写し）から、生の店舗名を短縮名に畳む。
 *
 * 各データ源は店舗名を好き勝手な表記で送ってくる（例:
 *   サロンボード「モネ-monet- 白髪染めと髪質改善のサロン　岡山下伊福院」
 *   NPS「monet 岡本」／月末報告書「岡山下伊福院」）。
 * 以前は新店のたびに各フックの対応表へ手で書き足していたが、書き漏れると
 * その源のデータだけ店舗に紐づかず「¥0」「0件」に見える（見た目で気づけない）。
 * Notion に店舗を登録すれば、ここで自動的に拾えるようにする。
 *
 * 既存の対応表は残し、それで決まらなかったときの受け皿として使う。
 */
import { STORE_MASTER } from "@/data/storeMaster";
import adsStoreFill from "@/data/adsStoreFill.json";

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

/** 店舗マスタのどれかに当たれば短縮名を、当たらなければ null を返す */
export function storeNameFromMaster(raw: string): string | null {
  return foldStoreName(raw, STORE_MASTER);
}

/**
 * 店舗が1つしかないエリア → その店舗名。
 * 広告の店舗欄が空で届いたとき、エリアから店舗を特定するのに使う。
 *
 * 数えるのは開店日がある店だけ（2026-11-29 林さん「広告は開店日がある店だけで数える」）。
 * 開店日が未来の店（本通り院 2026-12-21）も「開店日がある」ので含める。
 * 開店日が空の店は、上書きが無い限り数えない。
 * 上書きは client/src/data/adsStoreFill.json。
 * 2026-11-29 林さん「OPEN予定の芦屋院に入れる」（兵庫→芦屋院。岡本院には入れない）。
 * 同日「群馬は高崎院のこと。高崎院にまとめて」（群馬→高崎院）。
 */
export function datedStoresForAds<T extends { name: string; area: string; openedOn: string | null }>(stores: T[]): T[] {
  return stores.filter((s) => Boolean(s.openedOn));
}

export function singleStoreAreaOverrides(): Record<string, string> {
  return { ...(adsStoreFill.singleStoreAreaOverrides as Record<string, string>) };
}

export function singleStoreAreasFrom(
  stores: { name: string; area: string; openedOn: string | null }[],
  overrides: Record<string, string> = singleStoreAreaOverrides()
): Record<string, string> {
  const byArea = new Map<string, string[]>();
  for (const s of datedStoresForAds(stores)) {
    byArea.set(s.area, [...(byArea.get(s.area) || []), s.name]);
  }
  const out: Record<string, string> = {};
  byArea.forEach((names, area) => {
    if (names.length === 1) out[area] = names[0];
  });
  for (const [area, name] of Object.entries(overrides)) {
    if (name) out[area] = name;
  }
  return out;
}

export function singleStoreAreas(): Record<string, string> {
  return singleStoreAreasFrom(STORE_MASTER);
}

/** 渡した店のエリア名（接尾辞なし。例: 「岡山」） */
export function masterRegionBasesFrom(stores: readonly { area: string }[]): string[] {
  return Array.from(new Set(stores.map((s) => s.area.replace(/エリア$/, ""))));
}

/** 店舗マスタにあるエリア名（接尾辞なし。例: 「岡山」） */
export function masterRegionBases(): string[] {
  return masterRegionBasesFrom(STORE_MASTER);
}
