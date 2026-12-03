import { npsStaffKey } from "@/lib/npsStaffMatch";
import { staffStoreAtMonth } from "@/lib/staffStoreHistory";

type Answer = { staff: string; storeShort: string; date: string };
type Report = { name: string; nickname?: string; storeNormalized: string; reportMonth: string };
type Person = { name: string; displayName: string; store: string; storeHistory?: string; status: "active" | "retired"; retiredMonth: string | null };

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
    const month = r.date.slice(0, 7).replace(/\//g, "-");
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) continue;
    const key = npsStaffKey(name, store);
    if (reportKeys.has(`${month}|${key}`)) continue;
    let keys = byMonth.get(month);
    if (!keys) {
      keys = new Set();
      for (const p of roster) {
        if (p.status === "retired" && (!p.retiredMonth || p.retiredMonth <= month)) continue;
        const at = staffStoreAtMonth(p, month);
        if (!at) continue;
        for (const n of [p.name,p.displayName]) if (n.trim()) keys.add(npsStaffKey(n, at));
      }
      byMonth.set(month, keys);
    }
    if (!keys.has(key)) unresolved.set(key, { name, store });
  }
  return [...unresolved.values()];
}
