import { npsStaffKey } from "@/lib/npsStaffMatch";
import { staffStoresAtMonth } from "@/lib/staffStoreHistory";

type Answer = { staff: string; storeShort: string; date: string };
type Report = { name: string; nickname?: string; storeNormalized: string; reportMonth: string };
type Person = { name: string; displayName: string; store: string; storeHistory?: string; status: "active" | "retired"; retiredMonth: string | null };

/**
 * その月にその店舗にいる名簿の人の照合キー（店舗＋名前）。退職月以降の人は入れない。
 * 点検の参考欄と、アンケート一覧の「未マッチのスタッフ名」の注意（npsStaffWarnings.ts）で同じものを使う。
 */
export function rosterStaffKeysAtMonth(roster: readonly Person[], month: string): Set<string> {
  const keys = new Set<string>();
  for (const p of roster) {
    if (p.status === "retired" && p.retiredMonth && p.retiredMonth <= month) continue;
    for (const at of staffStoresAtMonth(p, month))
      for (const n of [p.name, p.displayName]) if (n.trim()) keys.add(npsStaffKey(n, at));
  }
  return keys;
}

/** 回答日から「YYYY-MM」。読めなければ "" */
export function answerMonth(date: string | undefined | null): string {
  const month = (date ?? "").slice(0, 7).replace(/\//g, "-");
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : "";
}

/** Returns unresolved store/person pairs for reference; never assigns a response to another person. */
export function unmatchedNpsRoster(records: readonly Answer[], reports: readonly Report[], roster: readonly Person[]) {
  const reportKeys = new Set<string>();
  for (const r of reports) {
    if (!r.storeNormalized || !r.reportMonth) continue;
    for (const name of [r.name, r.nickname]) if (name?.trim()) reportKeys.add(`${r.reportMonth}|${npsStaffKey(name, r.storeNormalized)}`);
  }
  const byMonth = new Map<string, Set<string>>();
  const unresolved = new Map<string, { name: string; store: string }>();
  for (const r of records) {
    const name = r.staff.trim(), store = r.storeShort.trim();
    if (!name || name === "選択しない" || !store) continue;
    const month = answerMonth(r.date);
    if (!month) continue;
    const key = npsStaffKey(name, store);
    if (reportKeys.has(`${month}|${key}`)) continue;
    let keys = byMonth.get(month);
    if (!keys) {
      keys = rosterStaffKeysAtMonth(roster, month);
      byMonth.set(month, keys);
    }
    if (!keys.has(key)) unresolved.set(key, { name, store });
  }
  return [...unresolved.values()];
}
