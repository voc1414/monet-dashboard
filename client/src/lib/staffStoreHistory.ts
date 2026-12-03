import { normalizeStoreKey } from "./storeKey";

export type StoreSpan = { store: string; from: string | null; to: string | null };

/**
 * 「店舗の履歴」を読む。空なら []。読めなければ null。
 * 例: 「福島院 〜2026-09 / 堀江院 2026-10〜」「土橋院 〜2026-11 / 本通り院 2026-12〜」
 */
export function parseStoreHistory(text: string | undefined | null): StoreSpan[] | null {
  const t = (text ?? "").trim();
  if (!t) return [];
  const spans: StoreSpan[] = [];
  for (const part of t.split(/\s*[/／]\s*/)) {
    const m = part.trim().match(/^(\S+)\s+(\d{4}-\d{2})?\s*[〜~]\s*(\d{4}-\d{2})?$/);
    if (!m || (!m[2] && !m[3])) return null; // 開始月も終了月も無い区間は書き方の誤り
    const [, store, from, to] = m;
    if (from && to && from > to) return null;
    spans.push({ store: normalizeStoreKey(store), from: from ?? null, to: to ?? null });
  }
  const sorted = [...spans].sort((a, b) => (a.from ?? "").localeCompare(b.from ?? ""));
  for (let i = 1; i < sorted.length; i++) {
    const prevEnd = sorted[i - 1].to ?? "9999-12";
    const curStart = sorted[i].from ?? "0000-01";
    if (curStart <= prevEnd) return null; // 区間が重なる（終わりのない区間のあとにさらに区間がある、も含む）
  }
  return sorted;
}

/** A valid history takes precedence; a gap is not evidence of placement. */
export function staffStoreAtMonth(person: { store: string; storeHistory?: string }, month: string) {
  const spans = parseStoreHistory(person.storeHistory);
  if (!spans) return "";
  if (!spans.length) return normalizeStoreKey(person.store);
  return spans.find(s => (!s.from || s.from <= month) && (!s.to || month <= s.to))?.store ?? "";
}
