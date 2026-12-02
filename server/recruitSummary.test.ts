import { describe, expect, it } from "vitest";
import current from "../client/src/data/recruitSummary.json";
import fixture from "./fixtures/recruitSummary-20261129.json";
import { STORE_MASTER } from "../client/src/data/storeMaster";
import {
  empKind,
  groupOfStage,
  isKnownEmployment,
  storeOf,
  summarizeRecruit,
  verifyKeys,
  type RecruitSnapshot,
} from "../client/src/lib/recruitSummary";
import { evaluateRecruit, expectedRecruit, type RecruitRow, type RecruitScreen } from "../scripts/verify/recruit";
import { HEADCOUNT_RATES, attachSlots, sumSlots, verifySlotKeys } from "../client/src/lib/recruitHeadcount";
import { buildOpenTimeline } from "../client/src/lib/openTimeline";
import {
  addCalendarMonthsYmd,
  isHearingReviewPending,
  notionDateToTokyoYmd,
} from "../scripts/lib/hearingReviewPending";

const ORDER = STORE_MASTER.map((s) => s.name);

function check(snap: RecruitSnapshot) {
  const s = summarizeRecruit(snap, ORDER);
  // どの行も1回だけ数える: 区分の合計＝店舗の行の合計＝Notionの行数
  expect(s.counted).toBe(snap.rowCount);
  expect(s.stores.reduce((a, r) => a + r.rowTotal, 0)).toBe(snap.rowCount);
  expect(s.byStage.reduce((a, x) => a + x.count, 0)).toBe(snap.rowCount);
  expect(s.byEmployment.reduce((a, x) => a + x.count, 0)).toBe(snap.rowCount);
  for (const r of [...s.stores, s.total]) {
    for (const e of [r.active, r.planned]) {
      expect(e.社員 + e.パート + e.未設定).toBe(e.total);
      expect(e.正社員 + e.時短 + e.日短).toBe(e.社員);
    }
    const other = Object.values(r.other).reduce((a, b) => a + b, 0);
    expect(r.active.total + r.planned.total + r.selecting + other).toBe(r.rowTotal);
  }
  return s;
}

describe("採用の集計", () => {
  it("2026-11-29 の写し: 113行がどこか1つに1回ずつ入り、区分の数が Notion と同じ", () => {
    const s = check(fixture as RecruitSnapshot);
    expect(s.rowCount).toBe(113);
    expect(s.byGroup).toEqual({ active: 42, planned: 6, selecting: 29, ended: 35, blank: 1, unknown: 0 });
    const stage = Object.fromEntries(s.byStage.map((x) => [x.stage, x.count]));
    expect(stage).toMatchObject({ 入社済: 42, 入社前: 12, 仮入社: 6, 事前ヒアリング待ち: 28, 空き待ち: 1, 辞退: 12, お断り: 4, 退職: 7, "": 1 });
    // 0件の選択肢も並ぶ
    expect(stage).toMatchObject({ 見学待ち: 0, 面接予定: 0, 内定済み未契約: 0, 内定済み契約完了: 0, 事前ヒアリング済み: 0 });
    expect(s.total.activeNotOnDashboard).toBe(9);
    expect(s.dashboardTarget).toEqual({ total: 40, active: 33, retired: 7, other: 0 });
    expect(s.total.naitei).toBe(14);
    expect(s.naiteiByGroup).toMatchObject({ active: 13, planned: 1, selecting: 0, ended: 3 });
  });

  it("群馬は高崎院にまとめ、岡山新店は別の行、本通院は本通り院にそろえ、店舗が空の人は希望店舗か店舗未定", () => {
    const s = check(fixture as RecruitSnapshot);
    const names = s.stores.map((r) => r.store);
    expect(names).toContain("高崎院");
    expect(names).not.toContain("群馬");
    expect(names).toContain("岡山新店");
    expect(names).toContain("本通り院");
    expect(names).not.toContain("本通院");
    expect(names[names.length - 1]).toBe("店舗未定");
    expect(storeOf({ store: "群馬", hope: "" })).toBe("高崎院");
    expect(storeOf({ store: "", hope: "福島院" })).toBe("福島院");
    expect(storeOf({ store: "", hope: "その他" })).toBe("店舗未定");
    expect(storeOf({ store: "", hope: "" })).toBe("店舗未定");
    expect(storeOf({ store: "本通り院", hope: "堀江院" })).toBe("本通り院");
    expect(storeOf({ store: "本通院", hope: "堀江院" })).toBe("本通り院");
  });

  it("いまの写しも合計が合い、スキーマの選択肢はすべて区分に入る", () => {
    const snap = current as RecruitSnapshot;
    check(snap);
    for (const o of snap.options.stage) expect(groupOfStage(o), o).not.toBe("unknown");
    for (const o of snap.options.employment) expect(isKnownEmployment(o), o).toBe(true);
  });

  it("自然辞退は終了に入り、未分類にしない", () => {
    expect(groupOfStage("自然辞退")).toBe("ended");
    const snap: RecruitSnapshot = {
      syncedAt: "2026-11-29T00:00:00+09:00",
      rowCount: 1,
      options: { stage: ["自然辞退"], employment: ["正社員"], store: ["堀江院"] },
      cells: [{ store: "堀江院", hope: "", employment: "正社員", stage: "自然辞退", oldStatus: "", dashboardTarget: false, count: 1 }],
    };
    const s = summarizeRecruit(snap, ORDER);
    expect(s.byGroup).toEqual({ active: 0, planned: 0, selecting: 0, ended: 1, blank: 0, unknown: 0 });
    expect(s.counted).toBe(1);
    const src = {
      rows: [{ store: "堀江院", hope: "", employment: "正社員", stage: "自然辞退", oldStatus: "", dashboardTarget: false }],
      stageOptions: ["自然辞退", "辞退", "お断り", "退職"],
    };
    const scr = {
      rows: "1",
      counted: "1",
      ended: "1/0/0",
      stages: "自然辞退:1,辞退:0,お断り:0,退職:0",
      gap: "0",
      reviewPending: "0",
      stores: { 堀江院: { active: "0/0/0", planned: "0/0/0", selecting: "0", naitei: "0" }, 全店合計: { active: "0/0/0", planned: "0/0/0", selecting: "0", naitei: "0" } },
    };
    // expectedRecruit の stages は stageOptions 順ではなく sort 済み
    const scrFull = { ...scr, stages: expectedRecruit(src).stages };
    // 席数の照合まで含める。席3は固定の店で、写しの席数には依存しない
    const master = [{ name: "堀江院", seats: 3, idealStaff: null, idealPart: null }];
    scrFull.stores.堀江院 = { ...scrFull.stores.堀江院, seats: "3", ideal: "3/2", idealSource: "auto/auto", remaining: "3/2" };
    scrFull.stores.全店合計 = { ...scrFull.stores.全店合計, seats: "3", ideal: "3/2", idealSource: "auto/auto", remaining: "3/2" };
    expect(evaluateRecruit(src, scrFull, master, HEADCOUNT_RATES).every((i) => i.status === "match")).toBe(true);
  });

  it("雇用形態の区分: A/B は同じ、空は未設定", () => {
    expect(empKind("時短正社員A")).toBe("時短");
    expect(empKind("日短正社員B")).toBe("日短");
    expect(empKind("正社員")).toBe("正社員");
    expect(empKind("パート")).toBe("パート");
    expect(empKind("")).toBe("未設定");
  });
});

describe("採用画面の照合（別に数え直す）", () => {
  function rowsOf(snap: RecruitSnapshot): RecruitRow[] {
    return snap.cells.flatMap((c) =>
      Array.from({ length: c.count }, () => ({
        store: c.store,
        hope: c.hope,
        employment: c.employment,
        stage: c.stage,
        oldStatus: c.oldStatus,
        dashboardTarget: c.dashboardTarget,
      })),
    );
  }

  function screenOf(snap: RecruitSnapshot): RecruitScreen {
    const s = summarizeRecruit(snap, ORDER);
    const stores: RecruitScreen["stores"] = {};
    const slots = attachSlots(s.stores, STORE_MASTER);
    const totalSlots = sumSlots(s.stores.map((r) => slots.get(r.store)!));
    for (const r of s.stores) stores[r.store] = { ...verifyKeys(r), ...verifySlotKeys(slots.get(r.store)!) };
    stores[s.total.store] = { ...verifyKeys(s.total), ...verifySlotKeys(totalSlots) };
    return {
      rows: String(s.rowCount),
      counted: String(s.counted),
      ended: [s.byGroup.ended, s.byGroup.blank, s.byGroup.unknown].join("/"),
      stages: s.byStage.map((x) => `${x.stage || "空"}:${x.count}`).join(","),
      gap: String(s.total.activeNotOnDashboard),
      reviewPending: String(snap.reviewPending ?? 0),
      stores,
    };
  }

  it("画面の数字と、Notion の行から別に数えた数字が全部一致する", () => {
    const snap = fixture as RecruitSnapshot;
    const src = { rows: rowsOf(snap), stageOptions: snap.options.stage };
    expect(expectedRecruit(src).rows).toBe("113");
    expect(evaluateRecruit(src, screenOf(snap), STORE_MASTER.map((s) => ({ name: s.name, seats: s.seats, idealStaff: s.idealStaff, idealPart: s.idealPart })), HEADCOUNT_RATES).every((i) => i.status === "match")).toBe(true);
  });

  it("Notion が1行変わると該当の項目だけ不一致になる", () => {
    const snap = fixture as RecruitSnapshot;
    const rows = rowsOf(snap);
    const i = rows.findIndex((r) => r.stage === "仮入社");
    rows[i] = { ...rows[i], stage: "入社済", dashboardTarget: true };
    const res = Object.fromEntries(evaluateRecruit({ rows, stageOptions: snap.options.stage }, screenOf(snap), STORE_MASTER.map((s) => ({ name: s.name, seats: s.seats, idealStaff: s.idealStaff, idealPart: s.idealPart })), HEADCOUNT_RATES).map((x) => [x.id, x.status]));
    expect(res.R1).toBe("mismatch");
    expect(res.R2).toBe("mismatch");
    expect(res.R3).toBe("match");
    expect(res.R5).toBe("mismatch");
    expect(res.R6).toBe("match");
    expect(res.R7).toBe("match");
    expect(res.R8).toBe("match");
    expect(res.R9).toBe("match");
    // 在籍と採用予定の間で動かすだけなので、残り（理想−在籍−採用予定）は変わらない
    expect(res.R10).toBe("match");
    expect(res.R11).toBe("match");
  });

  it("採用予定の人を1人外すと残り枠が不一致になる", () => {
    const snap = fixture as RecruitSnapshot;
    const rows = rowsOf(snap);
    const i = rows.findIndex((r) => r.stage === "仮入社");
    rows.splice(i, 1);
    const master = STORE_MASTER.map((s) => ({ name: s.name, seats: s.seats, idealStaff: s.idealStaff, idealPart: s.idealPart }));
    const res = Object.fromEntries(evaluateRecruit({ rows, stageOptions: snap.options.stage }, screenOf(snap), master, HEADCOUNT_RATES).map((x) => [x.id, x.status]));
    expect(res.R2).toBe("mismatch");
    expect(res.R6).toBe("mismatch");
    expect(res.R8).toBe("match");
    expect(res.R9).toBe("match");
    expect(res.R10).toBe("mismatch");
    expect(res.R11).toBe("match");
  });

  it("入社前を在籍にしても採用予定は変わらず、残り枠は減って不一致になる", () => {
    const snap = fixture as RecruitSnapshot;
    const rows = rowsOf(snap);
    const i = rows.findIndex((r) => r.stage === "入社前");
    rows[i] = { ...rows[i], stage: "入社済", dashboardTarget: true };
    const master = STORE_MASTER.map((s) => ({ name: s.name, seats: s.seats, idealStaff: s.idealStaff, idealPart: s.idealPart }));
    const res = Object.fromEntries(evaluateRecruit({ rows, stageOptions: snap.options.stage }, screenOf(snap), master, HEADCOUNT_RATES).map((x) => [x.id, x.status]));
    expect(res.R1).toBe("mismatch");
    expect(res.R2).toBe("match");
    expect(res.R3).toBe("match");
    expect(res.R10).toBe("mismatch");
  });

  it("読めなければ11項目ともデータなし", () => {
    expect(evaluateRecruit(null, null).map((x) => x.status)).toEqual(Array(11).fill("nodata"));
  });
});

describe("TimeRex登録後2か月・確認待ち（R11）", () => {
  it("暦月の足し方は7/31＋2か月が9/30、日付だけの値はずらさない", () => {
    expect(addCalendarMonthsYmd("2026-09-29", 2)).toBe("2026-11-29");
    expect(addCalendarMonthsYmd("2026-07-31", 2)).toBe("2026-09-30");
    expect(notionDateToTokyoYmd("2026-09-29")).toBe("2026-09-29");
    expect(notionDateToTokyoYmd("2026-09-28T16:00:00Z")).toBe("2026-09-29");
  });

  it("日時がある待ち／済みだけを数え、申込日だけの人（①）と他のステータスは入れない", () => {
    expect(isHearingReviewPending("事前ヒアリング待ち", "2026-09-29", "2026-11-29")).toBe(true);
    expect(isHearingReviewPending("事前ヒアリング待ち", "2026-09-30", "2026-11-29")).toBe(false);
    expect(isHearingReviewPending("事前ヒアリング済み", "2026-09-29T10:00:00+09:00", "2026-11-29")).toBe(true);
    expect(isHearingReviewPending("事前ヒアリング待ち", "", "2026-11-29")).toBe(false);
    expect(isHearingReviewPending("見学待ち", "2026-09-01", "2026-11-29")).toBe(false);
  });

  it("画面の件数と別に数えた件数が一致し、ずらすと R11 だけ不一致になる", () => {
    const src = {
      rows: [
        { store: "堀江院", hope: "", employment: "正社員", stage: "事前ヒアリング待ち", oldStatus: "", dashboardTarget: false, hearingAt: "2026-09-29" },
        { store: "堀江院", hope: "", employment: "正社員", stage: "事前ヒアリング待ち", oldStatus: "", dashboardTarget: false, hearingAt: "" },
        { store: "堀江院", hope: "", employment: "正社員", stage: "見学待ち", oldStatus: "", dashboardTarget: false, hearingAt: "2026-09-01" },
      ],
      stageOptions: ["事前ヒアリング待ち", "見学待ち"],
    };
    const today = "2026-11-29";
    expect(expectedRecruit(src, today).reviewPending).toBe("1");
    const baseStores = {
      堀江院: { active: "0/0/0", planned: "0/0/0", selecting: "3", naitei: "0" },
      全店合計: { active: "0/0/0", planned: "0/0/0", selecting: "3", naitei: "0" },
    };
    const scr = {
      rows: "3",
      counted: "3",
      ended: "0/0/0",
      stages: expectedRecruit(src, today).stages,
      gap: "0",
      reviewPending: "1",
      stores: baseStores,
    };
    const ok = Object.fromEntries(evaluateRecruit(src, scr, undefined, undefined, today).map((x) => [x.id, x.status]));
    expect(ok.R11).toBe("match");
    expect(ok.R3).toBe("match");
    const bad = Object.fromEntries(evaluateRecruit(src, { ...scr, reviewPending: "0" }, undefined, undefined, today).map((x) => [x.id, x.status]));
    expect(bad.R11).toBe("mismatch");
    expect(bad.R3).toBe("match");
  });
});

describe("マスタにあって人が0の店", () => {
  const cell = (store: string, count = 1) => ({
    store, hope: "", employment: "正社員", stage: "入社済", oldStatus: "", dashboardTarget: true, count,
  });
  const snap = (cells: ReturnType<typeof cell>[]): RecruitSnapshot => ({
    syncedAt: "2026-11-29T00:00:00+09:00",
    rowCount: cells.reduce((a, c) => a + c.count, 0),
    options: { stage: ["入社済"], employment: ["正社員"], store: [] },
    cells,
  });
  const master = [
    { name: "堀江院", area: "大阪エリア", openedOn: "2023-05-17", seats: 3, idealStaff: null, idealPart: null },
    { name: "芦屋院", area: "兵庫エリア", openedOn: null, seats: 4, idealStaff: null, idealPart: null },
    { name: "高崎院", area: "群馬エリア", openedOn: null, seats: 4, idealStaff: null, idealPart: null },
    { name: "本通院", area: "広島エリア", openedOn: "2026-12-21", seats: 4, idealStaff: null, idealPart: null },
  ];

  it("入社前と内定済み契約完了は採用予定に入らず、仮入社だけ残りを減らす", () => {
    const cell = (stage: string, employment: string) => ({
      store: "空席院", hope: "", employment, stage, oldStatus: "", dashboardTarget: false, count: 1,
    });
    const seats = [{ name: "空席院", seats: 4, idealStaff: null, idealPart: null }];
    const summary = summarizeRecruit({
      syncedAt: "2026-11-30T00:00:00+09:00",
      rowCount: 3,
      options: { stage: ["入社前", "仮入社", "内定済み契約完了"], employment: ["正社員", "パート"], store: ["空席院"] },
      cells: [cell("入社前", "正社員"), cell("仮入社", "正社員"), cell("内定済み契約完了", "パート")],
    }, ["空席院"]);
    const row = summary.stores.find((r) => r.store === "空席院")!;
    expect(groupOfStage("仮入社")).toBe("planned");
    expect(groupOfStage("入社前")).toBe("ended");
    expect(groupOfStage("内定済み契約完了")).toBe("ended");
    expect(row.planned).toMatchObject({ 社員: 1, パート: 0, 未設定: 0 });
    expect(row.active.total).toBe(0);
    expect(row.selecting).toBe(0);
    expect(summary.byGroup).toMatchObject({ planned: 1, ended: 2, active: 0, selecting: 0 });
    const slots = attachSlots(summary.stores, seats).get("空席院")!;
    expect(slots.remaining).toEqual({ 社員: 3, パート: 2 });
    // 3人とも採用予定だったときの残り（社員 4−2、パート 2−1）
    expect({ 社員: 4 - 2, パート: 2 - 1 }).toEqual({ 社員: 2, パート: 1 });

    const src = {
      rows: [
        { store: "空席院", hope: "", employment: "正社員", stage: "入社前", oldStatus: "", dashboardTarget: false },
        { store: "空席院", hope: "", employment: "正社員", stage: "仮入社", oldStatus: "", dashboardTarget: false },
        { store: "空席院", hope: "", employment: "パート", stage: "内定済み契約完了", oldStatus: "", dashboardTarget: false },
      ],
      stageOptions: ["入社前", "仮入社", "内定済み契約完了"],
    };
    const exp = expectedRecruit(src, "2026-11-30", seats);
    expect(exp.stores["空席院"]).toMatchObject({ active: "0/0/0", planned: "1/0/0", selecting: "0" });
    expect(exp.ended).toBe("2/0/0");
    const stores: RecruitScreen["stores"] = {};
    for (const r of summary.stores) stores[r.store] = { ...verifyKeys(r), ...verifySlotKeys(attachSlots(summary.stores, seats).get(r.store)!) };
    const total = sumSlots(summary.stores.map((r) => attachSlots(summary.stores, seats).get(r.store)!));
    stores[summary.total.store] = { ...verifyKeys(summary.total), ...verifySlotKeys(total) };
    const screen: RecruitScreen = {
      rows: "3",
      counted: "3",
      ended: [summary.byGroup.ended, summary.byGroup.blank, summary.byGroup.unknown].join("/"),
      stages: exp.stages,
      gap: "0",
      reviewPending: "0",
      stores,
    };
    expect(evaluateRecruit(src, screen, seats, HEADCOUNT_RATES, "2026-11-30").every((i) => i.status === "match")).toBe(true);
  });

  it("人が0で席4の店は、在籍0・採用予定0の行になり、残りは社員4・パート2", () => {
    const s = summarizeRecruit(snap([]), ["芦屋院"]);
    expect(s.stores.map((r) => r.store)).toEqual(["芦屋院"]);
    expect(s.stores[0].active).toMatchObject({ 社員: 0, パート: 0, total: 0 });
    expect(s.stores[0].planned).toMatchObject({ 社員: 0, パート: 0, total: 0 });
    expect(s.counted).toBe(0);
    const slots = attachSlots(s.stores, master).get("芦屋院")!;
    expect(slots.seats).toBe(4);
    expect(slots.ideal).toEqual({ 社員: 4, パート: 2 });
    expect(slots.remaining).toEqual({ 社員: 4, パート: 2 });
    expect(verifySlotKeys(slots).remaining).toBe("4/2");
  });

  it("すでに行がある店は空行を足さない", () => {
    const s = summarizeRecruit(snap([cell("堀江院", 2)]), ["堀江院", "芦屋院"]);
    expect(s.stores.filter((r) => r.store === "堀江院")).toHaveLength(1);
    expect(s.stores.find((r) => r.store === "堀江院")!.active.社員).toBe(2);
    expect(s.stores.filter((r) => r.store === "芦屋院")).toHaveLength(1);
    expect(s.stores.find((r) => r.store === "芦屋院")!.rowTotal).toBe(0);
  });

  it("群馬と高崎院、本通り院と本通院は1行にまとまる", () => {
    const gunma = summarizeRecruit(snap([cell("群馬")]), ["群馬", "高崎院"]);
    expect(gunma.stores.map((r) => r.store)).toEqual(["高崎院"]);
    expect(gunma.stores[0].active.社員).toBe(1);
    const hon = summarizeRecruit(snap([cell("本通り院")]), ["本通り院", "本通院"]);
    expect(hon.stores.map((r) => r.store)).toEqual(["本通り院"]);
    expect(hon.stores[0].active.社員).toBe(1);
  });

  it("0人・席4の店は、画面と照合が同じ行になり、照合は一致する", () => {
    const rates = { 社員: 1, パート: 0.5 };
    const seats = [{ name: "空院", seats: 4, idealStaff: null, idealPart: null }];
    const src = { rows: [] as RecruitRow[], stageOptions: ["入社済"] };
    const summary = summarizeRecruit(snap([]), ["空院"]);
    const slotMap = attachSlots(summary.stores, seats);
    const total = sumSlots(summary.stores.map((r) => slotMap.get(r.store)!));
    const stores: RecruitScreen["stores"] = {};
    for (const r of summary.stores) stores[r.store] = { ...verifyKeys(r), ...verifySlotKeys(slotMap.get(r.store)!) };
    stores[summary.total.store] = { ...verifyKeys(summary.total), ...verifySlotKeys(total) };
    const exp = expectedRecruit(src, "2026-11-29", seats);
    const screen: RecruitScreen = {
      rows: "0",
      counted: "0",
      ended: "0/0/0",
      stages: exp.stages,
      gap: "0",
      reviewPending: "0",
      stores,
    };
    expect(screen.stores["空院"]).toMatchObject({ active: "0/0/0", planned: "0/0/0", ideal: "4/2", remaining: "4/2" });
    expect(exp.stores["空院"]).toEqual({ active: "0/0/0", planned: "0/0/0", selecting: "0", naitei: "0" });
    expect(evaluateRecruit(src, screen, seats, rates, "2026-11-29").map((i) => `${i.id} ${i.status}`)).toEqual([
      "R1 match", "R2 match", "R3 match", "R4 match", "R5 match", "R6 match", "R7 match", "R8 match", "R9 match", "R10 match", "R11 match",
    ]);
  });

  it("照合は群馬と高崎院を1行にし、空の別名行を足さない", () => {
    const src = {
      rows: [{ store: "群馬", hope: "", employment: "正社員", stage: "入社済", oldStatus: "", dashboardTarget: true }],
      stageOptions: ["入社済"],
    };
    const master = [
      { name: "群馬", seats: 4, idealStaff: null, idealPart: null },
      { name: "高崎院", seats: 4, idealStaff: null, idealPart: null },
    ];
    const exp = expectedRecruit(src, "2026-11-29", master);
    expect(Object.keys(exp.stores).filter((k) => k !== "全店合計")).toEqual(["高崎院"]);
    expect(exp.stores["高崎院"]).toMatchObject({ active: "1/0/0", planned: "0/0/0" });
  });

  it("採用画面と開店タイムラインの合計は、0人の店を含めて同じ", () => {
    const s = summarizeRecruit(snap([cell("堀江院", 3)]), master.map((m) => m.name));
    const slots = attachSlots(s.stores, master);
    const recruitTotal = sumSlots(s.stores.map((r) => slots.get(r.store)!));
    const tl = buildOpenTimeline(master, s.stores, "2026-11-29");
    const entries = [...tl.upcoming, ...tl.undated, ...tl.past];
    expect(entries.map((e) => e.store).sort()).toEqual(s.stores.map((r) => r.store).sort());
    expect(entries.some((e) => e.store === "芦屋院")).toBe(true);
    const timelineTotal = sumSlots(entries.map((e) => e.slots));
    expect(timelineTotal.remaining).toEqual(recruitTotal.remaining);
    expect(recruitTotal.remaining.社員).toBeGreaterThan(0);
    expect(verifySlotKeys(slots.get("芦屋院")!).remaining).toBe("4/2");
  });
});
