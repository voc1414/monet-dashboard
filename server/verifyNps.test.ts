import { describe, expect, it } from "vitest";
import { evaluateNps, npsAnswersFromCsv, reportsFromCsv, type NpsScreen, type NpsScreenRow, type NpsSource, type NpsStoreView } from "../scripts/verify/nps";
import { VERIFY_ROW_IDS, VERIFY_GROUPS } from "../scripts/verify/items";

// 架空の名簿・回答だけを使う（実在の人は出さない）
const roster = [
  { name: "試験 一郎", displayName: "Ichi", kana: "しけん いちろう", store: "堀江院", retired: false, retiredMonth: null },
  { name: "試験 二子", displayName: "Futa", kana: "しけん ふたこ", store: "堀江院", retired: false, retiredMonth: null },
  { name: "試験 三代", displayName: "Mitsu", kana: "しけん みよ", store: "福島院", retired: true, retiredMonth: null },
  { name: "試験 四季", displayName: "Shiki", kana: "しけん しき", store: "福島院", retired: true, retiredMonth: "2026-10" },
];
const answers = [
  { month: "2026-10", store: "堀江院", staff: "Ichi", score: 10 },
  { month: "2026-10", store: "堀江院", staff: "試験 一郎", score: 6 },
  { month: "2026-11", store: "堀江院", staff: "Ichi", score: 9 },
  { month: "2026-11", store: "堀江院", staff: "Futa", score: 8 },
  { month: "2026-09", store: "福島院", staff: "Shiki", score: 10 },
];
// 店舗別には、担当の選択なしの回答も入る
const storeAnswers = [...answers.map(({ month, store, score }) => ({ month, store, score })), { month: "2026-11", store: "堀江院", score: 3 }];
const reports = [{ month: "2026-10", store: "堀江院", name: "試験 一郎" }];
const source: NpsSource = { answers, storeAnswers, reports, roster };

const row = (name: string, store: string, count: number, score: string, extra: Partial<NpsScreenRow> = {}): NpsScreenRow => ({ name, store, count, score, kind: "main", ...extra });
// 正しい画面（全期間・9月・10月・11月）
function goodView(): Record<string, NpsScreenRow[]> {
  return {
    all: [row("試験 一郎", "堀江院", 3, "33"), row("Futa", "堀江院", 1, "0")],
    "2026-09": [],
    "2026-10": [row("試験 一郎", "堀江院", 2, "0")],
    "2026-11": [row("Ichi", "堀江院", 1, "100"), row("Futa", "堀江院", 1, "0")],
  };
}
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

describe("NPS照合（NPS-L1/L2/S1）", () => {
  it("項目IDが照合の一覧に入っている", () => {
    for (const id of ["NPS-L1", "NPS-L2", "NPS-S1"]) {
      expect(VERIFY_ROW_IDS).toContain(id);
      expect(VERIFY_GROUPS as readonly string[]).toContain(id);
    }
  });

  it("元データどおりの画面は3項目とも一致", () => {
    const r = evaluateNps(source, screenOf(goodView()));
    expect(r.problems).toEqual([]);
    expect(r.items.map((i) => i.status)).toEqual(["match", "match", "match"]);
  });

  it("(a) 件数が1件でも違えば不一致", () => {
    const v = goodView();
    v.all[0] = row("試験 一郎", "堀江院", 2, "0");
    const r = evaluateNps(source, { ...screenOf(goodView()), adminStaff: v });
    expect(r.items.find((i) => i.id === "NPS-L1")?.status).toBe("mismatch");
    expect(r.items.find((i) => i.id === "NPS-L2")?.status).toBe("match");
    expect(r.problems.some((p) => p.check === "a")).toBe(true);
  });

  it("(a) スコアだけ違っても不一致", () => {
    const v = goodView();
    v["2026-11"][0] = row("Ichi", "堀江院", 1, "90");
    expect(evaluateNps(source, { ...screenOf(goodView()), staffStaff: v }).items[1].status).toBe("mismatch");
  });

  it("(b) 回答がある在籍者の行が無ければ不一致", () => {
    const v = goodView();
    v["2026-11"] = [row("Ichi", "堀江院", 1, "100")];
    const r = evaluateNps(source, { ...screenOf(goodView()), adminSurvey: v });
    expect(r.items[2].status).toBe("mismatch");
    expect(r.problems.some((p) => p.check === "b")).toBe(true);
  });

  it("(c) 名簿にいない・報告書もない行、回答も報告書もない行は余計", () => {
    const v = goodView();
    v["2026-11"].push(row("だれか", "堀江院", 0, ""));
    expect(evaluateNps(source, { ...screenOf(goodView()), adminStaff: v }).problems.some((p) => p.check === "c")).toBe(true);
    const w = goodView();
    w["2026-09"] = [row("Futa", "堀江院", 0, "")];
    expect(evaluateNps(source, { ...screenOf(goodView()), adminStaff: w }).problems.some((p) => p.check === "c")).toBe(true);
    // アンケート一覧はファンくるがあれば余計ではない
    const s = goodView();
    s["2026-09"] = [row("Futa", "堀江院", 0, "", { fankuru: 1 })];
    expect(evaluateNps(source, { ...screenOf(goodView()), adminSurvey: s }).problems).toEqual([]);
  });

  it("(d) 同じ人（呼び名と本名）が2行なら不一致", () => {
    const v = goodView();
    v["2026-10"] = [row("試験 一郎", "堀江院", 2, "0"), row("Ichi", "堀江院", 2, "0")];
    const r = evaluateNps(source, { ...screenOf(goodView()), staffSurvey: v });
    expect(r.items[2].status).toBe("mismatch");
    expect(r.problems.some((p) => p.check === "d")).toBe(true);
  });

  it("(e) 退職者：全期間では退職者を除外。月別は退職月の前や退職月が不明なら出てよい", () => {
    const v = goodView();
    v["2026-09"] = [row("Shiki", "福島院", 1, "100")];
    expect(evaluateNps(source, { ...screenOf(goodView()), adminStaff: v }).problems).toEqual([]);
    const w = goodView();
    w.all.push(row("Shiki", "福島院", 1, "100"));
    expect(evaluateNps(source, { ...screenOf(goodView()), adminStaff: w }).problems.some((p) => p.check === "e")).toBe(true);
    const x = goodView();
    x["2026-10"].push(row("Mitsu", "福島院", 0, ""));
    expect(evaluateNps(source, { ...screenOf(goodView()), adminStaff: x }).problems.some((p) => p.check === "e")).toBe(false);
    x.all.push(row("Mitsu", "福島院", 0, ""));
    expect(evaluateNps(source, { ...screenOf(goodView()), adminStaff: x }).problems.some((p) => p.check === "e")).toBe(true);

  });

  it("店舗別：件数・スコア・行の有無が1つでも違えば NPS-S1 が不一致", () => {
    const patch = (rows: { store: string; count: number; score: string }[]) => ({ ...stores, "2026-11": rows });
    const good11 = stores["2026-11"]!;
    expect(good11).toEqual([{ store: "堀江院", count: 3, score: "0" }]);
    for (const [key, rows] of [
      ["adminSurveyStores", [{ ...good11[0], count: 2 }]],
      ["staffSurveyStores", [{ ...good11[0], score: "33" }]],
      ["homeStores", []],
      ["homeStores", [good11[0], good11[0]]],
    ] as const) {
      const r = evaluateNps(source, { ...screenOf(goodView()), [key]: patch([...rows]) });
      expect(r.items.map((i) => i.status)).toEqual(["match", "match", "mismatch"]);
      expect(r.problems.every((p) => p.check === "store")).toBe(true);
    }
  });

  it("店舗別：店舗一覧は開店前の店・店舗マスタに無い店を見ない。0件の行は出てよい", () => {
    const early = { ...source, storeAnswers: [...storeAnswers, { month: "2026-10", store: "本通り院", score: 10 }, { month: "2026-11", store: "架空院", score: 10 }] };
    const all = storesOf(early.storeAnswers);
    const home = Object.fromEntries(Object.entries(all).map(([p, rows]) => [p, [...rows!.filter((r) => r.store === "堀江院" || r.store === "福島院"), { store: "高槻院", count: 0, score: "" }]]));
    const survey = { adminSurveyStores: all, staffSurveyStores: all };
    expect(evaluateNps(early, { ...screenOf(goodView()), ...survey, homeStores: home }).problems).toEqual([]);
    expect(evaluateNps(early, { ...screenOf(goodView()), ...survey, homeStores: home, staffSurveyStores: home }).items[2].status).toBe("mismatch");
  });

  it("期間を選べなかった・画面を読めなかったら一致にしない", () => {
    const v: Record<string, NpsScreenRow[] | null> = { ...goodView(), "2026-11": null };
    expect(evaluateNps(source, { ...screenOf(goodView()), adminStaff: v }).items[0].status).toBe("mismatch");
    expect(evaluateNps(source, { ...screenOf(goodView()), adminStaff: null }).items[0].status).toBe("nodata");
    expect(evaluateNps(source, { ...screenOf(goodView()), homeStores: null }).items.map((i) => i.status)).toEqual(["match", "match", "nodata"]);
    expect(evaluateNps(source, { ...screenOf(goodView()), homeStores: { ...stores, "2026-11": null } }).items[2].status).toBe("mismatch");
    expect(evaluateNps(null, screenOf(goodView())).items.every((i) => i.status === "nodata")).toBe(true);
  });

  it("CSVの読み取り：数字だけ・選択しないは数えない。報告月は前月", () => {
    const csv = ['"No.","口コミ作成日","サロン名","メニュー","スタッフ選択","NPS点数"', '"1","2026/11/02","monet 白髪染めと髪質改善のサロン 堀江院 2nd","x","Ichi","9"', '"2","2026/11/02","monet 堀江院","x","2579","9"', '"3","2026/11/03","monet 福島院","x","選択しない","3"'].join("\n");
    expect(npsAnswersFromCsv(csv)).toEqual([{ month: "2026-11", store: "堀江院2nd", staff: "Ichi", score: 9 }]);
    const rep = [
      "回答日時,氏名,所属店舗,システム表示名,LINE名,ニックネーム",
      "2026-03-31 11:41:04 pm,架空 古子,大阪堀江院,,,",
      "2026-12-03 10:00:00 am,試験 一郎,大阪堀江院,,,",
      "2026-12-03 10:00:00 am,試験 二郎,大阪堀江院,テスト,,",
      "2026-12-03 10:00:00 am,試験 三郎,大阪堀江院,,,TEST",
      "2026-12-03 10:00:00 am,試験 四郎,大阪堀江院,,test,",
    ].join("\n");
    expect(reportsFromCsv(rep, (s) => s.replace("大阪", ""))).toEqual([
      { month: "2026-11", store: "堀江院", name: "試験 一郎" },
      { month: "2026-11", store: "堀江院", name: "試験 四郎" },
    ]);
  });
});
