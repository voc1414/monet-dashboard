import { normalizeStoreKey } from "./storeKey";

/** from / to は「YYYY-MM」か「YYYY-MM-DD」。 */
export type StoreSpan = { store: string; from: string | null; to: string | null };

const DATE = String.raw`\d{4}-\d{2}(?:-\d{2})?`;
const PART = new RegExp(`^(\\S+)\\s+(${DATE})?\\s*[〜~]\\s*(${DATE})?$`);

/** 区間の比較用に日付へそろえる（月だけなら開始は1日、終了は月末扱い）。 */
const startDay = (v: string) => (v.length === 7 ? `${v}-01` : v);
const endDay = (v: string) => (v.length === 7 ? `${v}-31` : v);

/**
 * 「店舗の履歴」を読む。空なら []。読めなければ null。
 * 例: 「福島院 〜2026-09 / 堀江院 2026-10〜」「土橋院 〜2026-12-11 / 本通り院 2026-12-12〜」
 * 月の途中で移った人は日付まで書ける。その月は両方の店にいたことになる。
 */
export function parseStoreHistory(text: string | undefined | null): StoreSpan[] | null {
  const t = (text ?? "").trim();
  if (!t) return [];
  const spans: StoreSpan[] = [];
  for (const part of t.split(/\s*[/／]\s*/)) {
    const m = part.trim().match(PART);
    if (!m || (!m[2] && !m[3])) return null; // 開始も終了も無い区間は書き方の誤り
    const [, store, from, to] = m;
    if (from && to && startDay(from) > endDay(to)) return null;
    spans.push({ store: normalizeStoreKey(store), from: from ?? null, to: to ?? null });
  }
  const sorted = [...spans].sort((a, b) => startDay(a.from ?? "0000-01").localeCompare(startDay(b.from ?? "0000-01")));
  for (let i = 1; i < sorted.length; i++) {
    const prevEnd = endDay(sorted[i - 1].to ?? "9999-12");
    const curStart = startDay(sorted[i].from ?? "0000-01");
    if (curStart <= prevEnd) return null; // 区間が重なる（終わりのない区間のあとにさらに区間がある、も含む）
  }
  return sorted;
}

/** その月（YYYY-MM）にかかる区間か。日付まで書いた区間は、その日を含む月にかかる。 */
export function spanCoversMonth(span: StoreSpan, month: string): boolean {
  return (!span.from || span.from.slice(0, 7) <= month) && (!span.to || month <= span.to.slice(0, 7));
}

/** その月にいた店（月の途中で移った月は2店）。履歴が読めなければ []。 */
export function staffStoresAtMonth(person: { store: string; storeHistory?: string }, month: string): string[] {
  const spans = parseStoreHistory(person.storeHistory);
  if (!spans) return [];
  if (!spans.length) return [normalizeStoreKey(person.store)];
  return spans.filter((s) => spanCoversMonth(s, month)).map((s) => s.store);
}

/** A valid history takes precedence; a gap is not evidence of placement. */
export function staffStoreAtMonth(person: { store: string; storeHistory?: string }, month: string) {
  return staffStoresAtMonth(person, month)[0] ?? "";
}
