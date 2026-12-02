/**
 * 採用画面の席数・理想・残り枠。
 *
 * 係数は data/recruitHeadcount.json（コードに直書きしない）。
 * 理想は、Notion 店舗マスタの「理想社員／理想パート」に値があればその値、
 * 空なら 席数×係数 を切り上げる。席数が空で理想も空なら未設定（0 とは出さない）。
 * 残り＝理想−在籍−採用予定。未設定の雇用形態は残りに入れない。
 * 画面の残りはマイナスを 0 と出す。全店合計は足りない店（プラスの残り）だけを足す。
 * 超過は出さない（2026-11-29 林さん「超過は認知コスト高いだけだからいらない」）。
 *
 * 2026-11-29 林さん「席数から自動で出して、必要な店だけ手で直す」
 * 「1席あたり社員1人・パート0.5人」「残り枠は採用予定も引いて出して」。
 */
import ratesJson from "@/data/recruitHeadcount.json";
import type { StoreMasterEntry } from "@/data/storeMaster";
import { displayStoreName, type StoreRow } from "@/lib/recruitSummary";

export type IdealSource = "manual" | "auto" | "unset";

export type HeadcountPair = { 社員: number | null; パート: number | null };

export type StoreSlots = {
  seats: number | null;
  ideal: HeadcountPair;
  idealSource: { 社員: IdealSource; パート: IdealSource };
  remaining: HeadcountPair;
};

export type HeadcountRates = { 社員: number; パート: number };

export const HEADCOUNT_RATES: HeadcountRates = {
  社員: ratesJson.perSeat.社員,
  パート: ratesJson.perSeat.パート,
};

/** 席数×係数を切り上げる（3席×0.5＝1.5 → 2） */
export function autoIdeal(seats: number, rate: number): number {
  return Math.ceil(seats * rate);
}

export function resolveIdeal(
  manual: number | null,
  seats: number | null,
  rate: number,
): { value: number | null; source: IdealSource } {
  if (manual !== null) return { value: manual, source: "manual" };
  if (seats !== null) return { value: autoIdeal(seats, rate), source: "auto" };
  return { value: null, source: "unset" };
}

/** 残り＝理想−在籍−採用予定。理想が未設定なら残りも未設定。未設定の人は引かない。 */
export function remainingOf(ideal: number | null, active: number, planned: number): number | null {
  if (ideal === null) return null;
  return ideal - active - planned;
}

/** 画面・照合・合計用。未設定は未設定のまま、マイナスは 0 */
export function clampRemaining(n: number | null): number | null {
  if (n === null) return null;
  return n < 0 ? 0 : n;
}

export type MasterLike = Pick<StoreMasterEntry, "name" | "seats" | "idealStaff" | "idealPart">;

export function slotsForStore(row: StoreRow, master: MasterLike | undefined, rates: HeadcountRates = HEADCOUNT_RATES): StoreSlots {
  const seats = master?.seats ?? null;
  const staff = resolveIdeal(master?.idealStaff ?? null, seats, rates.社員);
  const part = resolveIdeal(master?.idealPart ?? null, seats, rates.パート);
  return {
    seats,
    ideal: { 社員: staff.value, パート: part.value },
    idealSource: { 社員: staff.source, パート: part.source },
    remaining: {
      社員: remainingOf(staff.value, row.active.社員, row.planned.社員),
      パート: remainingOf(part.value, row.active.パート, row.planned.パート),
    },
  };
}

/** 全店合計は、席・理想が出せる店だけを足す。残りは足りない分（プラス）だけを足す。超過は引かない */
export function sumSlots(items: StoreSlots[]): StoreSlots {
  const sum = (xs: (number | null)[]): number | null => {
    const nums = xs.filter((n): n is number => n !== null);
    return nums.length ? nums.reduce((a, b) => a + b, 0) : null;
  };
  const sumShortfall = (xs: (number | null)[]): number | null => {
    const nums = xs.filter((n): n is number => n !== null);
    if (!nums.length) return null;
    return nums.reduce((a, b) => a + Math.max(0, b), 0);
  };
  const sourceOf = (xs: IdealSource[]): IdealSource => {
    if (xs.every((s) => s === "unset")) return "unset";
    if (xs.some((s) => s === "manual") && xs.some((s) => s === "auto")) return "manual";
    if (xs.some((s) => s === "manual")) return "manual";
    if (xs.some((s) => s === "auto")) return "auto";
    return "unset";
  };
  return {
    seats: sum(items.map((s) => s.seats)),
    ideal: { 社員: sum(items.map((s) => s.ideal.社員)), パート: sum(items.map((s) => s.ideal.パート)) },
    idealSource: {
      社員: sourceOf(items.map((s) => s.idealSource.社員)),
      パート: sourceOf(items.map((s) => s.idealSource.パート)),
    },
    remaining: { 社員: sumShortfall(items.map((s) => s.remaining.社員)), パート: sumShortfall(items.map((s) => s.remaining.パート)) },
  };
}

export function masterByName(master: MasterLike[]): Map<string, MasterLike> {
  return new Map(master.map((s) => [displayStoreName(s.name), s]));
}

export function attachSlots(
  stores: StoreRow[],
  master: MasterLike[],
  rates: HeadcountRates = HEADCOUNT_RATES,
): Map<string, StoreSlots> {
  const by = masterByName(master);
  const map = new Map<string, StoreSlots>();
  for (const row of stores) map.set(row.store, slotsForStore(row, by.get(row.store), rates));
  return map;
}

/** 照合用。未設定は "none"。残りはマイナスを 0 にした値（画面と同じ） */
export function verifySlotKeys(s: StoreSlots): { seats: string; ideal: string; idealSource: string; remaining: string } {
  const n = (v: number | null) => (v === null ? "none" : String(v));
  const rem = (v: number | null) => (v === null ? "none" : String(clampRemaining(v)));
  return {
    seats: n(s.seats),
    ideal: `${n(s.ideal.社員)}/${n(s.ideal.パート)}`,
    idealSource: `${s.idealSource.社員}/${s.idealSource.パート}`,
    remaining: `${rem(s.remaining.社員)}/${rem(s.remaining.パート)}`,
  };
}

export function formatSeat(seats: number | null): string {
  return seats === null ? "未設定" : String(seats);
}

/** 席数・理想など。未設定は「未設定」。0 はそのまま 0 */
export function formatSlot(n: number | null): string {
  if (n === null) return "未設定";
  return String(n);
}

/** 残りの画面表示。未設定は「未設定」。マイナスは 0（超過は出さない） */
export function formatRemaining(n: number | null): string {
  if (n === null) return "未設定";
  return String(clampRemaining(n));
}

export function hasOpenSlot(s: StoreSlots): boolean {
  return (s.remaining.社員 ?? 0) > 0 || (s.remaining.パート ?? 0) > 0;
}
