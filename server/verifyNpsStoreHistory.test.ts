import { describe, expect, it } from "vitest";
import { evaluateNps, parseStoreHistory, type NpsScreen, type NpsScreenRow, type NpsSource, type NpsStoreView } from "../scripts/verify/nps";

// 架空の名簿だけ。異動した人（試験 五月：土橋院→12月から本通り院、名簿に店舗の履歴あり）と、同じ呼び名の別の店の2人（Rin）
const roster = [
  { name: "試験 五月", displayName: "Satsu", kana: "しけん さつき", store: "本通り院", retired: false, retiredMonth: null, storeHistory: "土橋院 〜2026-11 / 本通り院 2026-12〜" },
  { name: "試験 凛", displayName: "Rin", kana: "しけん りん", store: "堀江院", retired: true, retiredMonth: "2026-09" },
  { name: "見本 凛", displayName: "Rin", kana: "みほん りん", store: "高槻院", retired: false, retiredMonth: null },
];
const answers = [
  { month: "2026-10", store: "土橋院", staff: "Satsu", score: 10 },
  { month: "2026-11", store: "土橋院", staff: "Satsu", score: 9 },
  { month: "2026-12", store: "本通り院", staff: "Satsu", score: 10 },
  { month: "2026-08", store: "堀江院", staff: "Rin", score: 10 },
  { month: "2026-11", store: "高槻院", staff: "Rin", score: 6 },
];
const storeAnswers = answers.map(({ month, store, score }) => ({ month, store, score }));
const source: NpsSource = { answers, storeAnswers, reports: [], roster };
const row = (name: string, store: string, count: number, score: string): NpsScreenRow => ({ name, store, count, score, kind: "main" });
const good = (): Record<string, NpsScreenRow[]> => ({
  all: [row("Satsu", "土橋院", 2, "100"), row("Satsu", "本通り院", 1, "100"), row("Rin", "高槻院", 1, "-100")],
  "2026-08": [row("Rin", "堀江院", 1, "100")],
  "2026-10": [row("Satsu", "土橋院", 1, "100")],
  "2026-11": [row("Satsu", "土橋院", 1, "100"), row("Rin", "高槻院", 1, "-100")],
  "2026-12": [row("Satsu", "本通り院", 1, "100")],
});
/** 店舗別の欄が元の回答どおりに出ている画面 */
function storesOf(list: { month: string; store: string; score: number }[]): NpsStoreView {
  const out: Record<string, { store: string; count: number; score: string }[]> = {};
  for (const period of ["all", ...Array.from(new Set(list.map((a) => a.month)))]) {
    const by = new Map<string, number[]>();
    for (const a of list) if (period === "all" || a.month === period) by.set(a.store, [...(by.get(a.store) ?? []), a.score]);
    out[period] = [...by].map(([store, s]) => ({ store, count: s.length, score: String(Math.round(((s.filter((x) => x >= 9).length - s.filter((x) => x <= 6).length) / s.length) * 100)) }));
  }
  return out;
}
const stores = storesOf(storeAnswers);
const screenOf = (v: Record<string, NpsScreenRow[]>): NpsScreen => ({
  adminStaff: v, staffStaff: v, adminSurvey: v, staffSurvey: v, adminSurveyStores: stores, staffSurveyStores: stores, homeStores: stores,
});
const withAnswer = (a: { month: string; store: string; staff: string; score: number }) => ({ ...source, answers: [...answers, a] });

describe("店舗の履歴の読み方", () => {
  it("区間を読む・空は []", () => {
    expect(parseStoreHistory("土橋院 〜2026-11 / 本通り院 2026-12〜")).toEqual([
      { store: "土橋院", from: null, to: "2026-11" },
      { store: "本通り院", from: "2026-12", to: null },
    ]);
    expect(parseStoreHistory("")).toEqual([]);
  });
  it("読めない書き方・重なる区間・開始も終了も無い区間は null", () => {
    expect(parseStoreHistory("土橋院から本通り院")).toBeNull();
    expect(parseStoreHistory("土橋院 〜2026-11 / 本通り院 2026-11〜")).toBeNull();
    expect(parseStoreHistory("土橋院 〜")).toBeNull();
    expect(parseStoreHistory("土橋院 2026-12〜2026-11")).toBeNull();
  });

  it("月の途中の異動は日付まで読める", () => {
    expect(parseStoreHistory("土橋院 〜2026-12-11 / 本通り院 2026-12-12〜")).toEqual([
      { store: "土橋院", from: null, to: "2026-12-11" },
      { store: "本通り院", from: "2026-12-12", to: null },
    ]);
    expect(parseStoreHistory("土橋院 〜2026-12-12 / 本通り院 2026-12-12〜")).toBeNull();
    expect(parseStoreHistory("土橋院 〜2026-12 / 本通り院 2026-12-12〜")).toBeNull();
    expect(parseStoreHistory("土橋院 2026-12-20〜2026-12-01")).toBeNull();
  });
});

describe("NPS照合：店舗の履歴で、その月にいた店を決める", () => {
  it("異動の前後とも、その月にいた店の行なら一致", () => {
    expect(evaluateNps(source, screenOf(good())).problems).toEqual([]);
  });
  it("異動したあとの月に、前にいた店で回答がある行は名簿の人に当てない（余計な行）", () => {
    const v = good(); v["2026-12"].push(row("Satsu", "土橋院", 1, "100")); v.all[0] = row("Satsu", "土橋院", 3, "100");
    const r = evaluateNps(withAnswer({ month: "2026-12", store: "土橋院", staff: "Satsu", score: 10 }), screenOf(v));
    expect(r.problems.some((p) => p.check === "c" && p.period === "2026-12")).toBe(true);
  });
  it("異動する前の月に、あとの店で回答がある行も名簿の人に当てない", () => {
    const v = good(); v["2026-11"].push(row("Satsu", "本通り院", 1, "100")); v.all[1] = row("Satsu", "本通り院", 2, "100");
    const r = evaluateNps(withAnswer({ month: "2026-11", store: "本通り院", staff: "Satsu", score: 10 }), screenOf(v));
    expect(r.problems.some((p) => p.check === "c" && p.period === "2026-11")).toBe(true);
  });
  it("一度もいたことのない店の同じ名前の行は余計な行", () => {
    const v = good(); v["2026-11"].push(row("Satsu", "春日院", 0, ""));
    expect(evaluateNps(source, screenOf(v)).problems.some((p) => p.check === "c")).toBe(true);
  });
  it("同じ呼び名は、その月にその店にいた人だけ：堀江院の Rin は退職の人（11月に出たら退職者）", () => {
    const v = good(); v["2026-11"].push(row("Rin", "堀江院", 0, ""));
    expect(evaluateNps(source, screenOf(v)).problems.some((p) => p.check === "e")).toBe(true);
  });
  it("同じ人・同じ店・同じ月の二重は不一致。その月にいた店の回答の行が無いと漏れ", () => {
    const d = good(); d["2026-10"].push(row("試験 五月", "土橋院", 1, "100"));
    expect(evaluateNps(source, screenOf(d)).problems.some((p) => p.check === "d")).toBe(true);
    const b = good(); b["2026-11"] = [row("Rin", "高槻院", 1, "-100")];
    expect(evaluateNps(source, screenOf(b)).problems.some((p) => p.check === "b")).toBe(true);
  });
  it("店舗の履歴が読めない人がいたら3項目とも不一致（名簿の店舗に黙って戻さない）", () => {
    const bad = { ...source, roster: [{ ...roster[0], storeHistory: "土橋院→本通り院" }, roster[1], roster[2]] };
    const r = evaluateNps(bad, screenOf(good()));
    expect(r.items.every((i) => i.status === "mismatch")).toBe(true);
  });
  it("月の途中で移った月は、前の店と次の店の両方の行が名簿の人に当たる", () => {
    const mid = { ...source, roster: [{ ...roster[0], storeHistory: "土橋院 〜2026-12-11 / 本通り院 2026-12-12〜" }, roster[1], roster[2]] };
    const v = good(); v["2026-12"].push(row("Satsu", "土橋院", 1, "100")); v.all[0] = row("Satsu", "土橋院", 3, "100");
    const r = evaluateNps({ ...mid, answers: [...answers, { month: "2026-12", store: "土橋院", staff: "Satsu", score: 10 }] }, screenOf(v));
    expect(r.problems).toEqual([]);
  });
  it("店舗の履歴が空の人は今までどおり名簿の店舗で見る", () => {
    const plain = { ...source, roster: [{ ...roster[0], storeHistory: "" }, roster[1], roster[2]] };
    expect(evaluateNps(plain, screenOf(good())).problems.some((p) => p.check === "c")).toBe(true);
  });
});
