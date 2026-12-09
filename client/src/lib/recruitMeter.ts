/**
 * 採用画面のそろい具合（案6）。入力は既存の理想と残りだけ。
 * % = (理想 − あと) ÷ 理想。あとはマイナスを 0 にした残り（超過は出さない）。
 * 理想が無い店は % を付けない。100% を超える数は出さない。
 */
import { clampRemaining, type StoreSlots } from "@/lib/recruitHeadcount";
import type { StoreRow } from "@/lib/recruitSummary";

export type MeterStore = { store: string; slots: StoreSlots };

export type RatedStore = MeterStore & { percent: number };

export type MeterGroups = {
  /** 100% 未満。% の小さい順 */
  partial: RatedStore[];
  /** ちょうど 100%（超過で残り 0 になった店も含む） */
  full: RatedStore[];
  /** 理想が無く % を出せない店（店舗未定は含めない） */
  unset: MeterStore[];
  /** 店舗が空の人の行 */
  undecided: MeterStore | null;
};

/** 社員＋パートの理想。両方未設定、または合計が 0 以下なら null */
export function combinedIdeal(slots: StoreSlots): number | null {
  if (slots.ideal.社員 === null && slots.ideal.パート === null) return null;
  const n = (slots.ideal.社員 ?? 0) + (slots.ideal.パート ?? 0);
  return n > 0 ? n : null;
}

/** 画面に出すあと（マイナスは 0）。理想が無い側は足さない */
export function combinedShortfall(slots: StoreSlots): number | null {
  if (combinedIdeal(slots) === null) return null;
  const staff = slots.ideal.社員 === null ? 0 : (clampRemaining(slots.remaining.社員) ?? 0);
  const part = slots.ideal.パート === null ? 0 : (clampRemaining(slots.remaining.パート) ?? 0);
  return staff + part;
}

/**
 * そろい具合。0〜100 の整数。
 * 在籍も予定も 0 なら 0%。超過で残りがマイナスでも 100% で止め、100 を超えない。
 * 理想が未設定なら null。
 */
export function fillPercent(slots: StoreSlots): number | null {
  const ideal = combinedIdeal(slots);
  if (ideal === null) return null;
  const short = combinedShortfall(slots) ?? 0;
  const filled = ideal - short;
  const pct = (filled / ideal) * 100;
  return Math.round(Math.min(100, Math.max(0, pct)));
}

/** 雇用形態ごとの定員内で、在籍 → 入社予定 → 空き枠の順に割り当てる。 */
export function recruitMeterSegments(slots: StoreSlots, row: Pick<StoreRow, "active" | "planned">) {
  const ideal = combinedIdeal(slots);
  if (ideal === null) return null;
  let active = 0;
  let planned = 0;
  for (const kind of ["社員", "パート"] as const) {
    const capacity = slots.ideal[kind] ?? 0;
    const filled = Math.min(capacity, row.active[kind]);
    active += filled;
    planned += Math.min(capacity - filled, row.planned[kind]);
  }
  const vacant = ideal - active - planned;
  return { ideal, active, planned, vacant };
}

/** 文言の残り枠は入社予定で埋まる枠も含む。白い空き枠とは別に数える。 */
export function remainingIncludingPlanned(slots: StoreSlots, active: StoreRow["active"]) {
  const remaining = (kind: "社員" | "パート") => {
    const capacity = slots.ideal[kind];
    return capacity === null ? null : Math.max(0, capacity - active[kind]);
  };
  return { 社員: remaining("社員"), パート: remaining("パート") };
}

export function partitionRecruitMeters(items: MeterStore[], undecidedName = "店舗未定"): MeterGroups {
  const partial: RatedStore[] = [];
  const full: RatedStore[] = [];
  const unset: MeterStore[] = [];
  let undecided: MeterStore | null = null;
  for (const item of items) {
    if (item.store === undecidedName) {
      undecided = item;
      continue;
    }
    const percent = fillPercent(item.slots);
    if (percent === null) unset.push(item);
    else if (percent >= 100) full.push({ ...item, percent: 100 });
    else partial.push({ ...item, percent });
  }
  partial.sort((a, b) => a.percent - b.percent || a.store.localeCompare(b.store, "ja"));
  full.sort((a, b) => a.store.localeCompare(b.store, "ja"));
  unset.sort((a, b) => a.store.localeCompare(b.store, "ja"));
  return { partial, full, unset, undecided };
}

export function shortStoreCount(groups: MeterGroups): number {
  return groups.partial.length;
}

export type RecruitModalState = { open: boolean; store: string | null };

export const CLOSED_RECRUIT_MODAL: RecruitModalState = { open: false, store: null };

export type RecruitModalAction =
  | { type: "open"; store: string }
  | { type: "close" }
  | { type: "escape" }
  | { type: "backdrop" };

/** 一覧のタップで開き、閉じるボタン・Esc・背景タップはどれも閉じる。別ページへは行かない */
export function recruitModalReducer(state: RecruitModalState, action: RecruitModalAction): RecruitModalState {
  switch (action.type) {
    case "open":
      return { open: true, store: action.store };
    case "close":
    case "escape":
    case "backdrop":
      return CLOSED_RECRUIT_MODAL;
    default:
      return state;
  }
}
