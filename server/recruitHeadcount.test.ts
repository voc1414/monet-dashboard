import { describe, expect, it } from "vitest";
import current from "../client/src/data/recruitSummary.json";
import { STORE_MASTER } from "../client/src/data/storeMaster";
import ratesJson from "../client/src/data/recruitHeadcount.json";
import { displayStoreName, summarizeRecruit, type RecruitSnapshot, type StoreRow } from "../client/src/lib/recruitSummary";
import {
  HEADCOUNT_RATES,
  attachSlots,
  autoIdeal,
  clampRemaining,
  formatRemaining,
  formatSeat,
  formatSlot,
  remainingOf,
  resolveIdeal,
  slotsForStore,
  sumSlots,
  verifySlotKeys,
  type MasterLike,
} from "../client/src/lib/recruitHeadcount";

const emptyRow = (store: string, staff = 0, part = 0, pStaff = 0, pPart = 0): StoreRow =>
  ({
    store,
    active: { 社員: staff, 正社員: staff, 時短: 0, 日短: 0, パート: part, 未設定: 0, total: staff + part },
    planned: { 社員: pStaff, 正社員: pStaff, 時短: 0, 日短: 0, パート: pPart, 未設定: 0, total: pStaff + pPart },
    selecting: 0,
    selectingByStage: {},
    plannedByStage: {},
    naitei: 0,
    other: {},
    activeNotOnDashboard: 0,
    rowTotal: staff + part + pStaff + pPart,
  }) as StoreRow;

describe("理想の自動算出と残り枠", () => {
  it("係数は設定ファイルどおり（コードに直書きしない）", () => {
    expect(HEADCOUNT_RATES).toEqual({ 社員: 1, パート: 0.5 });
    expect(ratesJson.perSeat).toEqual({ 社員: 1, パート: 0.5 });
  });

  it("席数×係数を切り上げる", () => {
    expect(autoIdeal(3, 1)).toBe(3);
    expect(autoIdeal(3, 0.5)).toBe(2);
    expect(autoIdeal(4, 0.5)).toBe(2);
    expect(autoIdeal(5, 0.5)).toBe(3);
    expect(autoIdeal(6, 0.5)).toBe(3);
  });

  it("理想の列に値があれば手入力、空で席があれば自動、どちらも空なら未設定", () => {
    expect(resolveIdeal(4, 3, 1)).toEqual({ value: 4, source: "manual" });
    expect(resolveIdeal(null, 3, 1)).toEqual({ value: 3, source: "auto" });
    expect(resolveIdeal(null, null, 1)).toEqual({ value: null, source: "unset" });
    expect(resolveIdeal(0, 3, 1)).toEqual({ value: 0, source: "manual" });
  });

  it("残りは理想−在籍−採用予定。理想が空なら残りも空。計算上の不足超過はマイナス", () => {
    expect(remainingOf(4, 1, 2)).toBe(1);
    expect(remainingOf(4, 1, 4)).toBe(-1);
    expect(remainingOf(null, 1, 0)).toBe(null);
    expect(clampRemaining(-1)).toBe(0);
    expect(clampRemaining(0)).toBe(0);
    expect(clampRemaining(2)).toBe(2);
    expect(clampRemaining(null)).toBe(null);
  });

  it("席数が空の店は席・理想・残りを未設定とし、0 とは出さない", () => {
    const s = slotsForStore(emptyRow("群馬", 0, 0, 1, 0), undefined);
    expect(s.seats).toBe(null);
    expect(s.ideal).toEqual({ 社員: null, パート: null });
    expect(s.remaining).toEqual({ 社員: null, パート: null });
    expect(formatSeat(s.seats)).toBe("未設定");
    expect(formatSlot(s.remaining.社員)).toBe("未設定");
    expect(verifySlotKeys(s)).toEqual({ seats: "none", ideal: "none/none", idealSource: "unset/unset", remaining: "none/none" });
  });

  it("残りの表示はマイナスを 0 とし、超過とは出さない", () => {
    expect(formatRemaining(-1)).toBe("0");
    expect(formatRemaining(0)).toBe("0");
    expect(formatRemaining(2)).toBe("2");
    expect(formatRemaining(null)).toBe("未設定");
  });

  it("席3・自動で在籍3/0・予定0/1なら理想は社員3・パート2、残りは社員0・パート1", () => {
    const row = emptyRow("堀江院", 3, 0, 0, 1);
    const s = slotsForStore(row, { name: "堀江院", seats: 3, idealStaff: null, idealPart: null });
    expect(s.seats).toBe(3);
    expect(s.ideal).toEqual({ 社員: 3, パート: 2 });
    expect(s.idealSource).toEqual({ 社員: "auto", パート: "auto" });
    expect(row.active.社員).toBe(3);
    expect(row.active.パート).toBe(0);
    expect(row.planned.社員).toBe(0);
    expect(row.planned.パート).toBe(1);
    expect(s.remaining).toEqual({ 社員: 0, パート: 1 });
  });

  it("合計は未設定の店を0として足さない", () => {
    const a = slotsForStore(emptyRow("堀江院", 3, 0, 0, 1), { name: "堀江院", seats: 3, idealStaff: null, idealPart: null });
    const b = slotsForStore(emptyRow("群馬", 0, 0, 1, 0), undefined);
    const t = sumSlots([a, b]);
    expect(t.seats).toBe(3);
    expect(t.ideal).toEqual({ 社員: 3, パート: 2 });
    expect(t.remaining).toEqual({ 社員: 0, パート: 1 });
  });

  it("手入力の理想は席数×係数より優先する", () => {
    const master: MasterLike = { name: "福島院", seats: 5, idealStaff: 3, idealPart: 1 };
    const s = slotsForStore(emptyRow("福島院", 4, 2, 0, 0), master);
    expect(s.ideal).toEqual({ 社員: 3, パート: 1 });
    expect(s.idealSource).toEqual({ 社員: "manual", パート: "manual" });
    expect(s.remaining).toEqual({ 社員: -1, パート: -1 });
    expect(formatRemaining(s.remaining.社員)).toBe("0");
    expect(verifySlotKeys(s).remaining).toBe("0/0");
  });

  it("全店合計の残りは足りない分だけを足し、超過は引かない", () => {
    const short = slotsForStore(emptyRow("堀江院", 2, 0, 0, 0), { name: "堀江院", seats: 3, idealStaff: null, idealPart: null });
    const over = slotsForStore(emptyRow("岡本院", 6, 4, 0, 0), { name: "岡本院", seats: 4, idealStaff: null, idealPart: null });
    // 堀江: 理想 3/2、在籍 2/0 → 残り 1/2。岡本: 理想 4/2、在籍 6/4 → 残り -2/-2
    expect(short.remaining).toEqual({ 社員: 1, パート: 2 });
    expect(over.remaining).toEqual({ 社員: -2, パート: -2 });
    const t = sumSlots([short, over]);
    expect(t.remaining).toEqual({ 社員: 1, パート: 2 });
    expect(verifySlotKeys(t).remaining).toBe("1/2");
  });

  it("席4の岡山新店を足すと全店合計の残りは社員12・パート14。超過は0のまま引かない", () => {
    // 既存の不足 9/12 に、席4・採用予定社員1（理想4/2・残り3/2）を足すと 12/14。
    const base = slotsForStore(emptyRow("既存", 0, 0, 0, 0), { name: "既存", seats: 9, idealStaff: 9, idealPart: 12 });
    const okayama = slotsForStore(emptyRow("岡山新店", 0, 0, 1, 0), { name: "岡山新店", seats: 4, idealStaff: null, idealPart: null });
    const over = slotsForStore(emptyRow("岡本院", 6, 4, 0, 0), { name: "岡本院", seats: 4, idealStaff: null, idealPart: null });
    const shimo = slotsForStore(emptyRow("下伊福院", 4, 0, 0, 0), { name: "下伊福院", seats: 4, idealStaff: null, idealPart: null });
    const rakuraku = slotsForStore(emptyRow("楽々園院", 3, 1, 0, 1), { name: "楽々園院", seats: 4, idealStaff: null, idealPart: null });
    expect(base.remaining).toEqual({ 社員: 9, パート: 12 });
    expect(okayama.ideal).toEqual({ 社員: 4, パート: 2 });
    expect(okayama.idealSource).toEqual({ 社員: "auto", パート: "auto" });
    expect(okayama.remaining).toEqual({ 社員: 3, パート: 2 });
    expect(over.remaining).toEqual({ 社員: -2, パート: -2 });
    expect(verifySlotKeys(over).remaining).toBe("0/0");
    expect(shimo.remaining).toEqual({ 社員: 0, パート: 2 });
    expect(verifySlotKeys(shimo).remaining).toBe("0/2");
    expect(rakuraku.remaining).toEqual({ 社員: 1, パート: 0 });
    expect(verifySlotKeys(rakuraku).remaining).toBe("1/0");
    const t = sumSlots([base, okayama, over]);
    expect(t.remaining).toEqual({ 社員: 12, パート: 14 });
    expect(verifySlotKeys(t).remaining).toBe("12/14");
  });

  it("12/14の固定例に、0人・席4の店を足すと残りは社員16・パート16", () => {
    const cell = (store: string, employment: string, stage: string, count: number) => ({
      store, hope: "", employment, stage, oldStatus: "", dashboardTarget: false, count,
    });
    const snap: RecruitSnapshot = {
      syncedAt: "2026-11-29T00:00:00+09:00",
      rowCount: 11,
      options: { stage: ["入社済", "仮入社"], employment: ["正社員", "パート"], store: [] },
      cells: [
        cell("新店", "正社員", "仮入社", 1),
        cell("超過院", "正社員", "入社済", 6),
        cell("超過院", "パート", "入社済", 4),
      ],
    };
    const master = [
      { name: "既存", seats: 9, idealStaff: 9, idealPart: 12 },
      { name: "新店", seats: 4, idealStaff: null, idealPart: null },
      { name: "超過院", seats: 4, idealStaff: null, idealPart: null },
      { name: "空院", seats: 4, idealStaff: null, idealPart: null },
    ];
    const summary = summarizeRecruit(snap, master.map((s) => s.name));
    const map = attachSlots(summary.stores, master);
    const slotsOf = (names: string[]) => names.map((name) => map.get(name)!);
    expect(sumSlots(slotsOf(["既存", "新店", "超過院"])).remaining).toEqual({ 社員: 12, パート: 14 });
    const empty = map.get("空院")!;
    expect(summary.stores.filter((r) => r.store === "空院")).toHaveLength(1);
    expect(summary.stores.find((r) => r.store === "空院")!.active.total).toBe(0);
    expect(summary.stores.find((r) => r.store === "空院")!.planned.total).toBe(0);
    expect(empty.seats).toBe(4);
    expect(empty.ideal).toEqual({ 社員: 4, パート: 2 });
    expect(empty.remaining).toEqual({ 社員: 4, パート: 2 });
    expect(verifySlotKeys(map.get("超過院")!).remaining).toBe("0/0");
    expect(sumSlots(slotsOf(["既存", "新店", "超過院", "空院"])).remaining).toEqual({ 社員: 16, パート: 16 });
  });

  it("席を付けても在籍と採用予定は変わらない。群馬は高崎院に入り、マスタに無い店の席は空", () => {
    const snap: RecruitSnapshot = {
      syncedAt: "2026-11-29T00:00:00+09:00",
      rowCount: 3,
      options: { stage: ["仮入社"], employment: ["正社員"], store: ["群馬", "岡山新店"] },
      cells: [
        { store: "群馬", hope: "", employment: "正社員", stage: "仮入社", oldStatus: "", dashboardTarget: false, count: 1 },
        { store: "岡山新店", hope: "", employment: "正社員", stage: "仮入社", oldStatus: "", dashboardTarget: false, count: 1 },
        { store: "", hope: "", employment: "正社員", stage: "仮入社", oldStatus: "", dashboardTarget: false, count: 1 },
      ],
    };
    const master = [
      { name: "高崎院", seats: 4, idealStaff: null, idealPart: null },
      { name: "岡山新店", seats: 4, idealStaff: null, idealPart: null },
      { name: "福島院", seats: 5, idealStaff: null, idealPart: null },
      { name: "堀江院2nd", seats: 6, idealStaff: null, idealPart: null },
    ];
    const summary = summarizeRecruit(snap, master.map((s) => s.name));
    const before = summary.stores.map((r) => ({ store: r.store, active: r.active.total, planned: r.planned.total }));
    const map = attachSlots(summary.stores, master);
    expect(summary.stores.some((r) => r.store === "群馬")).toBe(false);
    expect(map.has("群馬")).toBe(false);
    for (const r of summary.stores) {
      const prev = before.find((b) => b.store === r.store)!;
      expect(r.active.total).toBe(prev.active);
      expect(r.planned.total).toBe(prev.planned);
    }
    const takasaki = map.get("高崎院")!;
    expect(takasaki.seats).toBe(4);
    expect(takasaki.ideal).toEqual({ 社員: 4, パート: 2 });
    expect(takasaki.idealSource).toEqual({ 社員: "auto", パート: "auto" });
    const takaRow = summary.stores.find((r) => r.store === "高崎院")!;
    expect(takaRow.planned.社員).toBe(1);
    expect(takaRow.planned.パート).toBe(0);
    expect(takaRow.active.社員).toBe(0);
    expect(takasaki.remaining).toEqual({ 社員: 3, パート: 2 });
    expect(verifySlotKeys(takasaki).remaining).toBe("3/2");
    expect(map.get("岡山新店")?.seats).toBe(4);
    expect(map.get("店舗未定")?.seats).toBe(null);
    expect(slotsForStore(emptyRow("堀江院2nd"), master[3]).seats).toBe(6);
    expect(slotsForStore(emptyRow("福島院"), master[2]).ideal).toEqual({ 社員: 5, パート: 3 });
  });

  it("今の写しは店ごとの不足の合計と一致し、席がある店には理想が入り、残りはマイナスにならない", () => {
    const summary = summarizeRecruit(current as RecruitSnapshot, STORE_MASTER.map((s) => s.name));
    const before = summary.stores.map((r) => ({ store: r.store, active: r.active.社員 + r.active.パート, planned: r.planned.社員 + r.planned.パート }));
    const map = attachSlots(summary.stores, STORE_MASTER);
    const slots = summary.stores.map((r) => map.get(r.store)!);
    const total = sumSlots(slots);
    const shortfall = (key: "社員" | "パート") => slots.reduce((sum, s) => sum + Math.max(0, s.remaining[key] ?? 0), 0);
    for (const key of ["社員", "パート"] as const) {
      const any = slots.some((s) => s.remaining[key] !== null);
      expect(total.remaining[key]).toBe(any ? shortfall(key) : null);
      expect(total.remaining[key] === null || total.remaining[key]! >= 0).toBe(true);
    }
    expect(summary.stores.some((r) => r.store === "群馬")).toBe(false);
    const names = new Set(STORE_MASTER.map((s) => displayStoreName(s.name)));
    for (const r of summary.stores) {
      const prev = before.find((b) => b.store === r.store)!;
      expect(r.active.社員 + r.active.パート).toBe(prev.active);
      expect(r.planned.社員 + r.planned.パート).toBe(prev.planned);
      const s = map.get(r.store)!;
      expect(verifySlotKeys(s).remaining).not.toMatch(/-/);
      const m = STORE_MASTER.find((x) => displayStoreName(x.name) === r.store);
      if (!names.has(r.store)) {
        expect(s.seats).toBeNull();
        expect(s.ideal).toEqual({ 社員: null, パート: null });
        expect(s.remaining).toEqual({ 社員: null, パート: null });
        continue;
      }
      expect(s.seats).toBe(m!.seats);
      const staffIdeal = m!.idealStaff ?? (m!.seats === null ? null : autoIdeal(m!.seats, HEADCOUNT_RATES.社員));
      const partIdeal = m!.idealPart ?? (m!.seats === null ? null : autoIdeal(m!.seats, HEADCOUNT_RATES.パート));
      expect(s.ideal).toEqual({ 社員: staffIdeal, パート: partIdeal });
      if (staffIdeal !== null) expect(s.remaining.社員).toBe(staffIdeal - r.active.社員 - r.planned.社員);
      if (partIdeal !== null) expect(s.remaining.パート).toBe(partIdeal - r.active.パート - r.planned.パート);
      if (m!.seats !== null) {
        expect(s.ideal.社員).not.toBeNull();
        expect(s.ideal.パート).not.toBeNull();
      }
    }
    expect(Array.isArray(current.cells)).toBe(true);
    expect(current.rowCount).toBe(current.cells.reduce((sum, c) => sum + c.count, 0));
  });
});
