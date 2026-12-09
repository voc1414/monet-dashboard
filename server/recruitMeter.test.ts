import { describe, expect, it } from "vitest";
import type { StoreSlots } from "../client/src/lib/recruitHeadcount";
import {
  CLOSED_RECRUIT_MODAL,
  fillPercent,
  partitionRecruitMeters,
  recruitModalReducer,
  recruitMeterSegments,
  remainingIncludingPlanned,
  shortStoreCount,
  type MeterStore,
} from "../client/src/lib/recruitMeter";

function slots(staffIdeal: number | null, partIdeal: number | null, staffRem: number | null, partRem: number | null): StoreSlots {
  return {
    seats: staffIdeal === null && partIdeal === null ? null : 4,
    ideal: { 社員: staffIdeal, パート: partIdeal },
    idealSource: {
      社員: staffIdeal === null ? "unset" : "auto",
      パート: partIdeal === null ? "unset" : "auto",
    },
    remaining: { 社員: staffRem, パート: partRem },
  };
}

const row = (store: string, s: StoreSlots): MeterStore => ({ store, slots: s });

describe("そろい具合の%", () => {
  it("在籍0・予定0（あと＝理想）は 0%", () => {
    expect(fillPercent(slots(4, 2, 4, 2))).toBe(0);
  });

  it("あとが 0 なら 100%", () => {
    expect(fillPercent(slots(3, 2, 0, 0))).toBe(100);
  });

  it("理想が未設定なら % を付けない", () => {
    expect(fillPercent(slots(null, null, null, null))).toBeNull();
  });

  it("超過（残りがマイナス）は 100% で止め、100 を超えない", () => {
    const pct = fillPercent(slots(4, 2, -3, -1));
    expect(pct).toBe(100);
    expect(pct).not.toBeGreaterThan(100);
  });

  it("社員とパートを足した理想とあとで割る", () => {
    // 理想 4+2=6、あと 1+1=2、そろった分 4 → 67%
    expect(fillPercent(slots(4, 2, 1, 1))).toBe(67);
  });
});

describe("一覧の並び", () => {
  const items: MeterStore[] = [
    row("土橋院", slots(4, 2, 0, 0)),
    row("堀江院", slots(4, 2, 4, 2)),
    row("福島院", slots(4, 2, 1, 1)),
    row("岡山新店", slots(null, null, null, null)),
    row("店舗未定", slots(null, null, null, null)),
    row("高槻院", slots(4, 2, -1, 0)),
  ];

  it("% の小さい順。100% は別グループ。未設定と店舗未定はメーターに混ぜない", () => {
    const g = partitionRecruitMeters(items);
    expect(g.partial.map((s) => [s.store, s.percent])).toEqual([
      ["堀江院", 0],
      ["福島院", 67],
    ]);
    expect(g.full.map((s) => s.store).sort()).toEqual(["土橋院", "高槻院"]);
    expect(g.full.every((s) => s.percent === 100)).toBe(true);
    expect(g.unset.map((s) => s.store)).toEqual(["岡山新店"]);
    expect(g.undecided?.store).toBe("店舗未定");
    expect(shortStoreCount(g)).toBe(2);
  });
});

describe("店舗詳細モーダル", () => {
  it("店を開くと名前を覚え、閉じる・Esc・背景タップはどれも閉じて別ページへ行かない", () => {
    const opened = recruitModalReducer(CLOSED_RECRUIT_MODAL, { type: "open", store: "堀江院" });
    expect(opened).toEqual({ open: true, store: "堀江院" });
    expect(recruitModalReducer(opened, { type: "close" })).toEqual(CLOSED_RECRUIT_MODAL);
    expect(recruitModalReducer(opened, { type: "escape" })).toEqual(CLOSED_RECRUIT_MODAL);
    expect(recruitModalReducer(opened, { type: "backdrop" })).toEqual(CLOSED_RECRUIT_MODAL);
  });
});

describe("在籍・入社予定・純空き枠の区分", () => {
  const counts = (staff: number, part: number, unset = 0) => ({ 社員: staff, パート: part, 未設定: unset });

  it("在籍と入社予定を重ねず、白は純粋な空き枠だけにする", () => {
    expect(recruitMeterSegments(slots(4, 2, 1, 1), {
      active: counts(2, 1), planned: counts(1, 0),
    })).toEqual({ ideal: 6, active: 3, planned: 1, vacant: 2 });
  });

  it("社員の超過をパートの空き枠に混ぜない", () => {
    expect(recruitMeterSegments(slots(4, 2, -2, 1), {
      active: counts(5, 0), planned: counts(1, 1),
    })).toEqual({ ideal: 6, active: 4, planned: 1, vacant: 1 });
  });

  it("定員が入社予定で全て埋まる場合、白を出さない", () => {
    expect(recruitMeterSegments(slots(2, 0, -1, 0), {
      active: counts(0, 0), planned: counts(3, 0),
    })).toEqual({ ideal: 2, active: 0, planned: 2, vacant: 0 });
  });

  it("理想未設定の雇用形態や雇用形態未設定の人数を混ぜない", () => {
    const people = { active: counts(0, 3, 2), planned: counts(0, 3, 1) };
    expect(recruitMeterSegments(slots(2, null, 2, null), people))
      .toEqual({ ideal: 2, active: 0, planned: 0, vacant: 2 });
    expect(recruitMeterSegments(slots(null, null, null, null), people)).toBeNull();
  });
});


describe("入社予定を含む残り枠の文言", () => {
  it("理想3・在籍1・入社予定1のとき、文言の残り2、白の空き1", () => {
    const s = slots(3, 0, 1, 0);
    const active = { 社員: 1, パート: 0, 未設定: 0 };
    const planned = { 社員: 1, パート: 0, 未設定: 0 };
    expect(remainingIncludingPlanned(s, active)).toEqual({ 社員: 2, パート: 0 });
    expect(recruitMeterSegments(s, { active, planned })?.vacant).toBe(1);
  });

  it("予定がなければ白と一致し、超過と未設定は区別する", () => {
    const active = { 社員: 4, パート: 1, 未設定: 0 };
    const planned = { 社員: 0, パート: 0, 未設定: 0 };
    const s = slots(3, 2, -1, 1);
    expect(remainingIncludingPlanned(s, active)).toEqual({ 社員: 0, パート: 1 });
    expect(recruitMeterSegments(s, { active, planned })?.vacant).toBe(1);
    expect(remainingIncludingPlanned(slots(null, 0, null, -1), active))
      .toEqual({ 社員: null, パート: 0 });
  });
});
