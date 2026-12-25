import { STAFF_MASTER, type StaffMasterEntry } from "@/data/staffMaster";
import { answerMonth, rosterStaffKeysAtMonth } from "@/lib/npsRosterCoverage";
import { npsStaffKey } from "@/lib/npsStaffMatch";
import { normalizeStoreKey } from "@/lib/storeKey";

type StaffIdentity = Pick<StaffMasterEntry, "store" | "name" | "displayName" | "kana" | "status">;
type NpsStaffChoice = { staff?: string | null; storeShort: string; date?: string };
type UnmatchedWarning = { staff: string; store: string; count: number };

const exactLabelKey = (label: string) => label.normalize("NFKC").replace(/\s/g, "").toLowerCase();

/**
 * The warning is about a current roster action, not whether a historical answer
 * belongs in the totals. Only an unambiguous, store-scoped retired identity
 * qualifies. Do not use fuzzy matches or cross-store display aliases here.
 */
export function isKnownRetiredNpsChoice(
  staff: string,
  store: string,
  roster: readonly StaffIdentity[] = STAFF_MASTER,
): boolean {
  const storeKey = normalizeStoreKey(store);
  const staffKey = exactLabelKey(staff);
  if (!storeKey || !staffKey) return false;
  const matches = roster.filter((person) =>
    normalizeStoreKey(person.store) === storeKey &&
    [person.name, person.displayName, person.kana].some((label) => label && exactLabelKey(label) === staffKey),
  );
  return matches.length === 1 && matches[0].status === "retired";
}

/**
 * 注意に出す名前だけを返す（回答そのものは減らさない・変えない）。
 * 月末報告書に名前がある人に加えて、回答の月にその店舗にいる名簿の人も「照合できた」とみなす。
 * 開店したばかりの店の人は、最初の月末報告書が出るまで報告書に名前が無いため（本通り院 2026-12-21 開店）。
 * 名簿は「店舗＋月」で見る。同じ呼び名の別の店の人では消えない。
 */
export function collectUnmatchedNpsWarnings(
  responses: readonly NpsStaffChoice[],
  reportNames: readonly string[],
  resolveKey: (staff: string) => string,
  roster: readonly StaffMasterEntry[] = STAFF_MASTER,
): UnmatchedWarning[] {
  if (!reportNames.length) return [];
  const rosterKeys = new Set(reportNames.map(resolveKey));
  const warnings = new Map<string, UnmatchedWarning>();
  const byMonth = new Map<string, Set<string>>();
  const onRoster = (staff: string, store: string, date?: string) => {
    const month = answerMonth(date);
    if (!month) return false;
    let keys = byMonth.get(month);
    if (!keys) byMonth.set(month, (keys = rosterStaffKeysAtMonth(roster, month)));
    return keys.has(npsStaffKey(staff, store));
  };
  for (const response of responses) {
    const staff = response.staff?.trim();
    if (!staff || staff === "選択しない") continue;
    const staffKey = resolveKey(staff);
    if (rosterKeys.has(staffKey) || isKnownRetiredNpsChoice(staff, response.storeShort)
      || onRoster(staff, response.storeShort, response.date)) continue;
    const key = JSON.stringify([staffKey, response.storeShort]);
    const existing = warnings.get(key);
    if (existing) existing.count++;
    else warnings.set(key, { staff, store: response.storeShort, count: 1 });
  }
  return Array.from(warnings.values()).sort((a, b) => b.count - a.count);
}
