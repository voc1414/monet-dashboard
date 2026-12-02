/**
 * 公式項目 T5・R12・R13・R14 だけを、画面の関数を使わずに計算する。
 * 入力は写し（taskLog / storeMaster / recruitSummary / recruitHeadcount）だけ。
 * run.ts / evaluate.ts からは呼ばない。人の名前は持たない。
 */
import { TASK_LOG_SYNCED_AT } from "../../client/src/data/taskLog";
import { STORE_MASTER } from "../../client/src/data/storeMaster";
import ratesJson from "../../client/src/data/recruitHeadcount.json";

const RATES = { 社員: ratesJson.perSeat.社員, パート: ratesJson.perSeat.パート };
const UNDECIDED = "店舗未定";

export const NOTION_ITEM_IDS = ["T5", "R12", "R13", "R14"] as const;

export type RecruitCell = {
  store: string;
  hope: string;
  employment: string;
  stage: string;
  count: number;
};

export type StoreCopy = {
  name: string;
  openedOn: string | null;
  seats: number | null;
  idealStaff: number | null;
  idealPart: number | null;
};

export type CheckRow = { id: "T5" | "R12" | "R13" | "R14"; store: string; value: string | number | null };

function storeOf(cell: Pick<RecruitCell, "store" | "hope">): string {
  const raw = cell.store.trim() || (cell.hope.trim() === "その他" ? "" : cell.hope.trim());
  if (!raw) return UNDECIDED;
  if (raw === "本通り院") return "本通院";
  if (raw === "群馬") return "高崎院";
  return raw;
}

function bucket(employment: string): "社員" | "パート" | "" {
  const e = employment.trim();
  if (e === "正社員" || e.startsWith("時短正社員") || e.startsWith("日短正社員")) return "社員";
  if (e === "パート") return "パート";
  return "";
}

function idealOf(manual: number | null, seats: number | null, rate: number): number | null {
  if (manual !== null) return manual;
  if (seats !== null) return Math.ceil(seats * rate);
  return null;
}

/** R12。理想が無い店は null（画面も％を出さない）。店舗未定は含めない。 */
export function fillPercents(cells: RecruitCell[], stores: StoreCopy[]): CheckRow[] {
  const head = new Map<string, { active: { 社員: number; パート: number }; planned: { 社員: number; パート: number } }>();
  const touch = (store: string) => {
    if (!head.has(store)) head.set(store, { active: { 社員: 0, パート: 0 }, planned: { 社員: 0, パート: 0 } });
    return head.get(store)!;
  };
  for (const c of cells) {
    if (!c.count) continue;
    const store = storeOf(c);
    if (store === UNDECIDED) continue;
    const kind = bucket(c.employment);
    if (!kind) continue;
    const stage = c.stage.trim();
    const row = touch(store);
    if (stage === "入社済") row.active[kind] += c.count;
    else if (stage === "仮入社") row.planned[kind] += c.count;
  }
  for (const s of stores) touch(s.name);
  const master = new Map(stores.map((s) => [s.name, s]));
  const out: CheckRow[] = [];
  for (const store of [...head.keys()].sort((a, b) => a.localeCompare(b, "ja"))) {
    const m = master.get(store);
    const seats = m?.seats ?? null;
    const staff = idealOf(m?.idealStaff ?? null, seats, RATES.社員);
    const part = idealOf(m?.idealPart ?? null, seats, RATES.パート);
    const ideal = staff === null && part === null ? null : (staff ?? 0) + (part ?? 0);
    let value: number | null = null;
    if (ideal !== null && ideal > 0) {
      const row = head.get(store)!;
      const shortStaff = staff === null ? 0 : Math.max(0, staff - row.active.社員 - row.planned.社員);
      const shortPart = part === null ? 0 : Math.max(0, part - row.active.パート - row.planned.パート);
      const filled = ideal - (shortStaff + shortPart);
      value = Math.round(Math.min(100, Math.max(0, (filled / ideal) * 100)));
    }
    out.push({ id: "R12", store, value });
  }
  return out;
}

export function usedOpenDate(openedOn: string | null): string | null {
  if (!openedOn) return null;
  if (/^\d{4}-\d{2}$/.test(openedOn)) return `${openedOn}-01`;
  return openedOn.slice(0, 10);
}

export function daysUntil(openedOn: string | null, today: string): number | null {
  const date = usedOpenDate(openedOn);
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const [y1, m1, d1] = today.split("-").map(Number);
  const [y2, m2, d2] = date.split("-").map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000);
}

export function openChecks(stores: StoreCopy[], today: string): { days: CheckRow[]; dates: CheckRow[] } {
  const days: CheckRow[] = [];
  const dates: CheckRow[] = [];
  for (const s of stores) {
    days.push({ id: "R13", store: s.name, value: daysUntil(s.openedOn, today) });
    dates.push({ id: "R14", store: s.name, value: usedOpenDate(s.openedOn) });
  }
  return { days, dates };
}

export function syncedAtCheck(): CheckRow {
  return { id: "T5", store: "", value: TASK_LOG_SYNCED_AT };
}

export function tokyoToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function masterCopies(): StoreCopy[] {
  return STORE_MASTER.map((s) => ({
    name: s.name,
    openedOn: s.openedOn,
    seats: s.seats,
    idealStaff: s.idealStaff,
    idealPart: s.idealPart,
  }));
}
