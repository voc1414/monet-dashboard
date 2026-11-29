import { describe, expect, it } from "vitest";
import current from "../client/src/data/recruitSummary.json";
import { STORE_MASTER } from "../client/src/data/storeMaster";
import ratesJson from "../client/src/data/recruitHeadcount.json";
import { summarizeRecruit, type RecruitSnapshot, type StoreRow } from "../client/src/lib/recruitSummary";
import {
  HEADCOUNT_RATES,
  attachSlots,
  autoIdeal,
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

  it("残りは理想−在籍−採用予定。理想が空なら残りも空。超過はマイナス", () => {
    expect(remainingOf(4, 1, 2)).toBe(1);
    expect(remainingOf(4, 1, 4)).toBe(-1);
    expect(remainingOf(null, 1, 0)).toBe(null);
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

  it("表示はマイナスを超過◯、0 は 0", () => {
    expect(formatSlot(-1)).toBe("超過1");
    expect(formatSlot(0)).toBe("0");
    expect(formatSlot(2)).toBe("2");
  });

  it("堀江院（席3・自動）の今の写し: 理想 社員3・パート2、残り 社員0・パート1", () => {
    const summary = summarizeRecruit(current as RecruitSnapshot, STORE_MASTER.map((s) => s.name));
    const horie = summary.stores.find((r) => r.store === "堀江院")!;
    const master = STORE_MASTER.find((s) => s.name === "堀江院")!;
    const s = slotsForStore(horie, master);
    expect(master.seats).toBe(3);
    expect(s.ideal).toEqual({ 社員: 3, パート: 2 });
    expect(s.idealSource).toEqual({ 社員: "auto", パート: "auto" });
    expect(horie.active.社員).toBe(3);
    expect(horie.active.パート).toBe(0);
    expect(horie.planned.社員).toBe(0);
    expect(horie.planned.パート).toBe(1);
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
    expect(formatSlot(s.remaining.社員)).toBe("超過1");
  });

  it("今の写しに席を付けても、在籍と採用予定の合計は崩れない", () => {
    const summary = summarizeRecruit(current as RecruitSnapshot, STORE_MASTER.map((s) => s.name));
    const map = attachSlots(summary.stores, STORE_MASTER);
    expect(map.get("群馬")?.seats).toBe(null);
    expect(map.get("岡山新店")?.seats).toBe(null);
    expect(map.get("店舗未定")?.seats).toBe(null);
    expect(map.get("堀江院2nd")?.seats).toBe(6);
    expect(map.get("福島院")?.ideal.社員).toBe(5);
    expect(map.get("福島院")?.ideal.パート).toBe(3);
  });
});
