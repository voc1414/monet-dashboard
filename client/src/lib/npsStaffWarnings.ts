import { STAFF_MASTER, type StaffMasterEntry } from "@/data/staffMaster";
import { normalizeStoreKey } from "@/lib/storeKey";

type StaffIdentity = Pick<StaffMasterEntry, "store" | "name" | "displayName" | "kana" | "status">;
type NpsStaffChoice = { staff?: string | null; storeShort: string };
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

/** Returns warning entries only: never filters or changes the source responses. */
export function collectUnmatchedNpsWarnings(
  responses: readonly NpsStaffChoice[],
  reportNames: readonly string[],
  resolveKey: (staff: string) => string,
): UnmatchedWarning[] {
  if (!reportNames.length) return [];
  const rosterKeys = new Set(reportNames.map(resolveKey));
  const warnings = new Map<string, UnmatchedWarning>();
  for (const response of responses) {
    const staff = response.staff?.trim();
    if (!staff || staff === "選択しない") continue;
    const staffKey = resolveKey(staff);
    if (rosterKeys.has(staffKey) || isKnownRetiredNpsChoice(staff, response.storeShort)) continue;
    const key = JSON.stringify([staffKey, response.storeShort]);
    const existing = warnings.get(key);
    if (existing) existing.count++;
    else warnings.set(key, { staff, store: response.storeShort, count: 1 });
  }
  return Array.from(warnings.values()).sort((a, b) => b.count - a.count);
}
