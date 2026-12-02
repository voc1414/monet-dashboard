/**
 * 開店タイムライン。開店日は店舗マスタの openedOn、人数は採用画面と同じ理想・あと・選考中。
 * 今日は Asia/Tokyo の暦日。あとがマイナスでも画面は 0（超過は出さない）。
 */
import { slotsForStore, type StoreSlots } from "@/lib/recruitHeadcount";
import { displayStoreName, UNDECIDED, type StoreRow } from "@/lib/recruitSummary";
import type { StoreMasterEntry } from "@/data/storeMaster";

/** Asia/Tokyo の暦日。scripts/lib/hearingReviewPending.ts の tokyoYmd と同じ規則 */
export function todayYmd(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** 開店日までの日数。今日なら 0。過去は負。日付は暦日同士で比べる */
export function daysUntilOpen(openedOn: string, today: string): number {
  const [y1, m1, d1] = today.split("-").map(Number);
  const [y2, m2, d2] = openedOn.split("-").map(Number);
  const a = Date.UTC(y1, m1 - 1, d1);
  const b = Date.UTC(y2, m2 - 1, d2);
  return Math.round((b - a) / 86_400_000);
}

export type TimelineEntry = {
  store: string;
  openedOn: string | null;
  /** 未定なら null。今日なら 0 */
  days: number | null;
  row: StoreRow;
  slots: StoreSlots;
};

export type OpenTimeline = {
  next: TimelineEntry | null;
  upcoming: TimelineEntry[];
  undated: TimelineEntry[];
  past: TimelineEntry[];
};

const SKIP = new Set([UNDECIDED, "全店合計"]);

function blankRow(store: string): StoreRow {
  const emp = { 社員: 0, 正社員: 0, 時短: 0, 日短: 0, パート: 0, 未設定: 0, total: 0 };
  return {
    store,
    active: { ...emp },
    planned: { ...emp },
    selecting: 0,
    selectingByStage: {},
    plannedByStage: {},
    naitei: 0,
    other: {},
    activeNotOnDashboard: 0,
    rowTotal: 0,
  };
}

export function buildOpenTimeline(
  master: Pick<StoreMasterEntry, "name" | "openedOn" | "seats" | "idealStaff" | "idealPart">[],
  recruitRows: StoreRow[],
  today: string,
): OpenTimeline {
  const byRecruit = new Map(recruitRows.filter((r) => !SKIP.has(r.store)).map((r) => [displayStoreName(r.store), r]));
  const byMaster = new Map(master.map((s) => [displayStoreName(s.name), s]));
  const names = new Set<string>([...byMaster.keys(), ...byRecruit.keys()]);
  const entries: TimelineEntry[] = [];
  for (const store of names) {
    const m = byMaster.get(store);
    const row = byRecruit.get(store) ?? blankRow(store);
    const slots = slotsForStore(row, m);
    const openedOn = m ? m.openedOn : null;
    entries.push({
      store,
      openedOn,
      days: openedOn ? daysUntilOpen(openedOn, today) : null,
      row,
      slots,
    });
  }
  const byDate = (a: TimelineEntry, b: TimelineEntry) =>
    (a.openedOn || "").localeCompare(b.openedOn || "") || a.store.localeCompare(b.store, "ja");
  const upcoming = entries.filter((e) => e.openedOn !== null && (e.days ?? 0) >= 0).sort(byDate);
  const past = entries.filter((e) => e.openedOn !== null && (e.days ?? 0) < 0).sort(byDate);
  const undated = entries.filter((e) => e.openedOn === null).sort((a, b) => a.store.localeCompare(b.store, "ja"));
  return { next: upcoming[0] ?? null, upcoming, undated, past };
}
