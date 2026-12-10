import { describe, expect, it } from "vitest";
import { CURRENT_ADS_DIAGNOSIS, storesInGradeOrder } from "../client/src/data/adsDiagnosis";
import { ADS_DIAGNOSIS_20261127 } from "../client/src/data/adsDiagnosis/2026-11-27";
import { shukyakuSpendByStore } from "../client/src/data/adsDiagnosis/metaAdsets";
import { STORE_MASTER } from "../client/src/data/storeMaster";
import {
  beforeOpening,
  beforeOpeningVisitNote,
  diagnosisNewVisits,
  diagnosisPendingLines,
  diagnosisSlots,
  formatPendingPercent,
  formatPendingYen,
  formatYen,
  KASUGA_PARTIAL_NOTE,
  KASUGA_PENDING_NOTE,
  parseYmdRange,
  PENDING_LABEL,
  shownEarlyNewVisits,
  shownEarlySlots,
  storeMetricTexts,
  sumVisitsInRange,
  type VisitRow,
} from "../client/src/lib/metricGap";

const period = parseYmdRange(CURRENT_ADS_DIAGNOSIS.periodAds)!;

describe("診断と広告の数値の抜け", () => {
  it("春日の固定値は92と部分集計の注記。日次が無いnullは確認中。行があれば診断期間の分だけ足す", () => {
    const kasuga = CURRENT_ADS_DIAGNOSIS.stores.find((s) => s.name === "春日")!;
    expect(kasuga.newVisits).toBe(92);
    expect(kasuga.grade).toBe("C");
    expect(kasuga.action).toBe("問題なし");

    const fromSnapshot = diagnosisNewVisits({
      storeName: "春日",
      snapshot: kasuga.newVisits,
      rows: [],
      since: period.since,
      until: period.until,
    });
    expect(fromSnapshot).toEqual({ text: "92", note: KASUGA_PARTIAL_NOTE });

    const empty = diagnosisNewVisits({
      storeName: "春日",
      snapshot: null,
      rows: [],
      since: period.since,
      until: period.until,
    });
    expect(empty).toEqual({ text: PENDING_LABEL, note: KASUGA_PENDING_NOTE });

    // 系列の最初の行は 11/9。期間より前の行があると、すでに営業中とみなしてこの注記は付かない。
    const rows: VisitRow[] = [
      { store: "春日院", date: "2026-11-09", newCount: 2 },
      { store: "春日院", date: "2026-11-16", newCount: 3 },
      { store: "春日院", date: "2026-11-26", newCount: 4 },
      { store: "春日院", date: "2026-11-29", newCount: 100 },
      { store: "堀江院", date: "2026-11-09", newCount: 50 },
      { store: "monet 白髪染めと髪質改善のサロン 春日院【モネ】", date: "2026-11-10", newCount: 1 },
    ];
    const filled = diagnosisNewVisits({
      storeName: "春日",
      snapshot: null,
      rows,
      since: period.since,
      until: period.until,
    });
    const expected = sumVisitsInRange(rows, "春日", period.since, period.until)!;
    expect(expected.total).toBe(2 + 3 + 4 + 1);
    expect(expected.first).toBe("2026-11-09");
    expect(filled.text).toBe(String(expected.total));
    expect(filled.note).toBe(KASUGA_PARTIAL_NOTE);
    expect(kasuga.grade).toBe("C");
    expect(kasuga.newVisits).toBe(92);
  });

  it("期間より前から営業している店は、初日に行が無くても注記しない。途中開始と本通は変えない", () => {
    expect(period).toEqual({ since: "2026-10-30", until: "2026-11-28" });

    // 堀江院2nd: 10/30 は来店ゼロで行が無い。期間内の最初の行は 10/31。系列はそれより前からある。
    const horie2: VisitRow[] = [
      { store: "堀江院2nd", date: "2025-12-01", newCount: 8 },
      { store: "堀江院2nd", date: "2026-10-31", newCount: 1 },
      { store: "堀江院2nd", date: "2026-11-15", newCount: 3 },
      { store: "堀江院2nd", date: "2026-11-29", newCount: 100 },
    ];
    expect(sumVisitsInRange(horie2, "堀江2nd", period.since, period.until)).toEqual({
      total: 4,
      first: "2026-10-31",
    });
    const second = diagnosisNewVisits({
      storeName: "堀江2nd",
      snapshot: 4,
      rows: horie2,
      since: period.since,
      until: period.until,
    });
    expect(second).toEqual({ text: "4", note: null });

    // 期間の初日に行がある店は、これまでどおり注記なし。
    const horie = diagnosisNewVisits({
      storeName: "堀江",
      snapshot: 47,
      rows: [
        { store: "堀江院", date: "2025-12-01", newCount: 1 },
        { store: "堀江院", date: period.since, newCount: 2 },
        { store: "堀江院", date: "2026-11-01", newCount: 3 },
      ],
      since: period.since,
      until: period.until,
    });
    expect(horie).toEqual({ text: "5", note: null });

    // 系列そのものが期間の途中から始まる店（春日の 11/9 以外）は、少なめの注記のまま。
    const mid = diagnosisNewVisits({
      storeName: "下伊福",
      snapshot: null,
      rows: [
        { store: "下伊福院", date: "2026-11-20", newCount: 2 },
        { store: "下伊福院", date: "2026-11-21", newCount: 1 },
      ],
      since: period.since,
      until: period.until,
    });
    expect(mid).toEqual({ text: "3", note: "11/20以降の分（少なめに出ている可能性）" });

    const honPending = diagnosisNewVisits({
      storeName: "本通",
      snapshot: null,
      rows: [],
      since: period.since,
      until: period.until,
    });
    const honNote = "開店前（開店日2026-12-21）";
    expect(honPending).toEqual({ text: PENDING_LABEL, note: honNote });
    expect(shownEarlyNewVisits("本通", honPending, true)).toEqual({ text: "—", note: honNote });
  });

  it("スナップショットに数がある院は、日次が無くてもその数。0枠は確認中にしない", () => {
    const horie = CURRENT_ADS_DIAGNOSIS.stores.find((s) => s.name === "堀江")!;
    const shown = diagnosisNewVisits({
      storeName: "堀江",
      snapshot: horie.newVisits,
      rows: [],
      since: period.since,
      until: period.until,
    });
    expect(shown.text).toBe(String(horie.newVisits));
    expect(shown.note).toBeNull();

    const second = CURRENT_ADS_DIAGNOSIS.stores.find((s) => s.name === "堀江2nd")!;
    expect(second.slotsCut).toBe(2);
    const slots = diagnosisSlots(second);
    expect(slots.text).toContain("カット 2枠");
    expect(slots.text).not.toBe(PENDING_LABEL);

    const zero = diagnosisSlots({ slotsCut: 0, slotsColor: 0, slotsNote: null });
    expect(zero.text).toContain("カット 0枠");
    expect(zero.text).toContain("カット＋カラー 0枠");
    expect(zero.text).not.toBe(PENDING_LABEL);

    const colorMissing = diagnosisSlots({ slotsCut: 4, slotsColor: null, slotsNote: null });
    expect(colorMissing.text).toBe(`カット 4枠 ／ カット＋カラー ${PENDING_LABEL}`);

    const hon = CURRENT_ADS_DIAGNOSIS.stores.find((s) => s.name === "本通")!;
    const honSlots = diagnosisSlots(hon);
    expect(honSlots.text).toBe(PENDING_LABEL);
    expect(honSlots.note).toContain("未掲載");
    expect(shownEarlySlots(honSlots, true)).toEqual({ text: "—", note: honSlots.note });
    expect(shownEarlySlots(honSlots, false)).toEqual(honSlots);
  });

  const OPENING = [
    { name: "本通り院", openedOn: "2026-12-21" },
    { name: "高崎院", openedOn: null },
    { name: "芦屋院", openedOn: null },
    { name: "春日院", openedOn: "2026-11-12" },
    { name: "堀江院", openedOn: "2023-05-17" },
  ];

  it("本通・高崎・芦屋は開店前。春日は営業中。判定の記録は変えない", () => {
    expect(beforeOpening("本通", period.until, OPENING)).toBe(true);
    expect(beforeOpening("本通り院", period.until, OPENING)).toBe(true);
    expect(beforeOpening("高崎院", period.until, OPENING)).toBe(true);
    expect(beforeOpening("芦屋", period.until, OPENING)).toBe(true);
    expect(beforeOpening("春日", period.until, OPENING)).toBe(false);
    expect(beforeOpening("堀江院", period.until, OPENING)).toBe(false);
    const hon = CURRENT_ADS_DIAGNOSIS.stores.find((s) => s.name === "本通")!;
    expect(hon.grade).toBe("C");
    expect(hon.newVisits).toBeNull();
    expect(beforeOpeningVisitNote("2026-12-21")).toBe("開店前（開店日2026-12-21）");
  });

  it("開店前で新規来店が確認中のときは「—」と開店日の注記。半角スペースは入れない", () => {
    const note = beforeOpeningVisitNote("2026-12-21");
    expect(note).toBe("開店前（開店日2026-12-21）");
    expect(note).not.toMatch(/ /);

    const pending = diagnosisNewVisits({
      storeName: "本通",
      snapshot: null,
      rows: [],
      since: period.since,
      until: period.until,
      master: OPENING,
    });
    expect(pending).toEqual({ text: PENDING_LABEL, note });
    expect(shownEarlyNewVisits("本通", pending, true, OPENING)).toEqual({ text: "—", note });
    expect(shownEarlyNewVisits("本通り院", pending, true, OPENING)).toEqual({ text: "—", note });
    expect(shownEarlyNewVisits("本通", pending, false, OPENING)).toEqual(pending);
    expect(shownEarlyNewVisits("本通", { text: "4", note: null }, true, OPENING)).toEqual({ text: "4", note: null });
    expect(shownEarlyNewVisits("本通", { text: "…", note: null }, true, OPENING)).toEqual({ text: "…", note: null });

    const live = storeMetricTexts({
      name: "本通り院",
      spend: 1,
      line: 1,
      newVisits: null,
      periodUntil: period.until,
      master: OPENING,
    });
    expect(live.newVisits).toEqual({ text: PENDING_LABEL, note });

    const takasaki = diagnosisNewVisits({
      storeName: "高崎院",
      snapshot: null,
      rows: [],
      since: period.since,
      until: period.until,
      master: OPENING,
    });
    expect(takasaki.note).toBe("開店日未定");
    expect(shownEarlyNewVisits("高崎", takasaki, true, OPENING)).toEqual({ text: "—", note: "開店日未定" });
  });

  it("今の写しの開店日でも、未来と未定は開店前、過ぎた店は開店前ではない", () => {
    for (const s of STORE_MASTER) {
      const early = !s.openedOn || s.openedOn > period.until;
      expect(beforeOpening(s.name, period.until), s.name).toBe(early);
      if (!early) continue;
      const pending = diagnosisNewVisits({
        storeName: s.name,
        snapshot: null,
        rows: [],
        since: period.since,
        until: period.until,
      });
      if (s.name.replace(/院/g, "") === "春日") continue;
      const note = s.openedOn ? beforeOpeningVisitNote(s.openedOn) : "開店日未定";
      expect(pending.note, s.name).toBe(note);
      expect(note).not.toMatch(/ /);
    }
  });

  it("11/29は春日の新規来店が固定値なので、日次が無くても確認中にしない", () => {
    const withoutRows = diagnosisPendingLines(
      CURRENT_ADS_DIAGNOSIS.stores,
      [],
      period.since,
      period.until,
      CURRENT_ADS_DIAGNOSIS.totals.spendYen,
    );
    expect(withoutRows.some((line) => line.startsWith("春日の新規来店"))).toBe(false);
    expect(withoutRows.some((line) => line.includes("ずれる"))).toBe(false);
    for (const store of CURRENT_ADS_DIAGNOSIS.stores) {
      if (!beforeOpening(store.name, period.until)) continue;
      expect(withoutRows.some((line) => line.startsWith(`${store.name}の`)), store.name).toBe(false);
    }
    const fixedOpening = [
      { name: "本通り院", openedOn: "2026-12-21" },
      { name: "春日院", openedOn: "2026-11-12" },
    ];
    const fixedLines = diagnosisPendingLines(
      [
        { name: "本通", spendYen: 1, lineReg: 1, costPerRegYen: 1, newVisits: null, slotsCut: null, slotsColor: null, slotsNote: null },
        { name: "春日", spendYen: 1, lineReg: 1, costPerRegYen: 1, newVisits: null, slotsCut: 1, slotsColor: 1, slotsNote: null },
      ],
      [],
      period.since,
      period.until,
      2,
      true,
      fixedOpening,
    );
    expect(fixedLines.some((line) => line.includes("本通"))).toBe(false);
    expect(fixedLines.some((line) => line.startsWith("春日の新規来店"))).toBe(true);

    const missingKasuga = CURRENT_ADS_DIAGNOSIS.stores.map((store) =>
      store.name === "春日" ? { ...store, newVisits: null } : store,
    );
    const pending = diagnosisPendingLines(
      missingKasuga,
      [],
      period.since,
      period.until,
      CURRENT_ADS_DIAGNOSIS.totals.spendYen,
      true,
      [{ name: "春日院", openedOn: "2020-01-01" }],
    );
    expect(pending.some((line) => line.startsWith("春日の新規来店") && line.includes(KASUGA_PENDING_NOTE))).toBe(true);
  });

  it("11/27の広告費は当時の広告セットと一致する。11/29の院別合計は全店合計と一致する", () => {
    const meta = shukyakuSpendByStore();
    expect(meta.unassigned).toBe(0);
    expect(meta.total).toBe(ADS_DIAGNOSIS_20261127.totals.spendYen);
    const funnel: Record<string, number> = {
      福島: 90205,
      高槻: 45083,
      春日: 79873,
      姪浜: 51426,
      土橋: 45052,
      下伊福: 41077,
    };
    let roundedOff = 0;
    for (const store of ADS_DIAGNOSIS_20261127.stores) {
      expect(store.spendYen).toBe(meta.byStore[store.name]);
      if (funnel[store.name] != null) roundedOff += store.spendYen - funnel[store.name];
    }
    expect(roundedOff).toBe(17);
    const previousSum = ADS_DIAGNOSIS_20261127.stores.reduce((sum, store) => sum + store.spendYen, 0);
    expect(previousSum).toBe(meta.total);

    const storeSum = CURRENT_ADS_DIAGNOSIS.stores.reduce((sum, store) => sum + store.spendYen, 0);
    expect(storeSum).toBe(CURRENT_ADS_DIAGNOSIS.totals.spendYen);
    expect(storeSum).toBe(584525);
    expect(storesInGradeOrder(CURRENT_ADS_DIAGNOSIS.stores).map((s) => s.grade).join("")).toBe("AAABBBBCCCC");
    for (const store of CURRENT_ADS_DIAGNOSIS.stores) {
      expect(store.action).not.toContain(PENDING_LABEL);
    }
  });

  it("未取得のCTR・CPMは確認中。0はそのまま出す", () => {
    expect(formatPendingPercent(null)).toBe(PENDING_LABEL);
    expect(formatPendingPercent(Number.NaN)).toBe(PENDING_LABEL);
    expect(formatPendingPercent(0)).toBe("0%");
    expect(formatPendingPercent(3.93)).toBe("3.93%");
    expect(formatPendingYen(null)).toBe(PENDING_LABEL);
    expect(formatPendingYen(0)).toBe("¥0");
    expect(formatPendingYen(1604)).toBe("¥1,604");
  });

  it("広告ページは0を残し、無いものだけ確認中。NaNは確認中", () => {
    const zero = storeMetricTexts({
      name: "高崎院",
      spend: 0,
      line: 0,
      newVisits: 0,
      periodUntil: period.until,
    });
    expect(zero.spend.text).toBe("¥0");
    expect(zero.line.text).toBe("0");
    expect(zero.newVisits.text).toBe("0");
    expect(zero.lineUnit.text).toBe(PENDING_LABEL);
    expect(zero.lineUnit.note).toContain("登録が0");
    expect(zero.gaps.map((gap) => gap.metric)).toEqual(["LINE登録単価"]);

    const missing = storeMetricTexts({
      name: "春日院",
      spend: Number.NaN,
      line: null,
      newVisits: null,
      periodUntil: period.until,
    });
    expect(missing.spend.text).toBe(PENDING_LABEL);
    expect(missing.line.note).toContain("流入タグ");
    expect(missing.newVisits.note).toBe(KASUGA_PENDING_NOTE);
    expect(missing.gaps.map((gap) => gap.metric)).toEqual(["広告費", "LINE登録", "LINE登録単価", "新規来店"]);

    const partial = storeMetricTexts({
      name: "春日院",
      spend: 100,
      line: 4,
      newVisits: 7,
      periodUntil: period.until,
    });
    expect(partial.lineUnit.text).toBe(formatYen(100 / 4).text);
    const shiftedSpend = storeMetricTexts({
      name: "堀江院",
      spend: 700,
      lineSpend: 800,
      line: 10,
      newVisits: 1,
      periodUntil: period.until,
    });
    expect(shiftedSpend.spend.text).toBe("¥700");
    expect(shiftedSpend.lineUnit.text).toBe(formatYen(800 / 10).text);
    expect(partial.newVisits.text).toBe("7");
    expect(partial.newVisits.note).toBeNull();
    expect(partial.gaps).toEqual([]);

    const unopened = storeMetricTexts({
      name: "本通り院",
      spend: 54376,
      line: 185,
      newVisits: null,
      periodUntil: period.until,
      beforeOpening: true,
    });
    expect(unopened.spend.text).toBe("¥54,376");
    expect(unopened.line.text).toBe("185");
    expect(unopened.newVisits).toEqual({ text: "—", note: null });
    expect(unopened.gaps).toEqual([]);

    const undecided = storeMetricTexts({
      name: "高崎院",
      spend: 0,
      line: null,
      newVisits: null,
      periodUntil: period.until,
      beforeOpening: true,
    });
    expect(undecided.spend.text).toBe("¥0");
    expect(undecided.line.text).toBe("—");
    expect(undecided.newVisits.text).toBe("—");
    expect(undecided.gaps).toEqual([]);
  });
});
