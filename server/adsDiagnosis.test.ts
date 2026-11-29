import { describe, expect, it } from "vitest";
import { CURRENT_ADS_DIAGNOSIS, lpMetricLines, snapshotFixedLabel, storesInGradeOrder } from "../client/src/data/adsDiagnosis";

describe("集客広告 店舗診断 2026-11-29", () => {
  const stores = storesInGradeOrder(CURRENT_ADS_DIAGNOSIS.stores);

  it("並びは A → B → C。Cは問題なし", () => {
    expect(stores.map((s) => s.grade).join("")).toBe("AAABBBBCCCC");
    expect(stores.filter((s) => s.grade === "C").every((s) => s.action === "問題なし")).toBe(true);
  });

  it("表の値は11/29の固定値。無いものは null のまま", () => {
    const by = Object.fromEntries(stores.map((s) => [s.name, s]));
    expect(by["堀江"].regRatePct).toBe(36.2);
    expect(by["堀江"].slotsCut).toBe(4);
    expect(by["春日"].slotsCut).toBe(115);
    expect(by["春日"].newVisits).toBe(92);
    expect(by["本通"].newVisits).toBeNull();
    expect(by["本通"].slotsCut).toBeNull();
    expect(by["本通"].slotsColor).toBeNull();
    expect(by["本通"].slotsNote).toContain("未掲載");
    expect(by["堀江2nd"].lpReachPct).toBe(23.13);
    expect(by["姪浜"].regRateNote).toBeNull();
    expect(by["姪浜"].slotsCut).toBe(9);
    expect(Object.fromEntries(stores.map((s) => [s.name, s.leads]))).toEqual({
      堀江: 141,
      堀江2nd: 73,
      楽々園: 170,
      福島: 279,
      高槻: 231,
      姪浜: 243,
      土橋: 160,
      春日: 603,
      岡本: 335,
      本通: 431,
      下伊福: 251,
    });
  });

  it("CTRとCPMは未取得。履歴は11院とも null。確認中は合計と判定に混ぜない", () => {
    expect(CURRENT_ADS_DIAGNOSIS.pending.length).toBeGreaterThan(0);
    expect(CURRENT_ADS_DIAGNOSIS.pending.join("\n")).toContain("CTRとCPM");
    expect(JSON.stringify(CURRENT_ADS_DIAGNOSIS.totals)).not.toContain("確認中");
    for (const store of stores) {
      expect(store.ctrPct).toBeNull();
      expect(store.cpmYen).toBeNull();
      expect(store.history).toBeNull();
      expect(store.action).not.toContain("確認中");
    }
  });

  it("見出しは期間と取得日の固定値で、ライブの広告ページと区別できる", () => {
    expect(CURRENT_ADS_DIAGNOSIS.periodAds).toBe("2026-10-30〜2026-11-28");
    expect(CURRENT_ADS_DIAGNOSIS.periodSlots).toBe("2026-11-29〜2026-12-12");
    expect(snapshotFixedLabel(CURRENT_ADS_DIAGNOSIS)).toBe("10/30〜11/28の固定値（11/29取得）");
    expect(
      snapshotFixedLabel({
        id: "custom",
        periodAds: "2026-10-30〜2026-11-28",
        sources: [{ id: "meta", label: "Meta", fetchedAt: "2026-11-29 10:40" }],
      }),
    ).toBe("10/30〜11/28の固定値（11/29取得）");
  });

  it("全院のLPは11/29の過去30日。未登録の表示は残さない", () => {
    expect(JSON.stringify(CURRENT_ADS_DIAGNOSIS)).not.toContain("未登録");
    expect(CURRENT_ADS_DIAGNOSIS.missing).toEqual(["動画ごとの数字"]);
    expect(Object.fromEntries(stores.map((s) => [s.name, s.lpReachPct]))).toEqual({
      堀江: 26.47,
      堀江2nd: 23.13,
      楽々園: 21.23,
      福島: 22.06,
      高槻: 33.33,
      姪浜: 30.25,
      土橋: 25.75,
      春日: 38.11,
      岡本: 29.64,
      本通: 41.95,
      下伊福: 27.32,
    });
    expect(Object.fromEntries(stores.map((s) => [s.name, s.lpNote]))).toEqual({
      堀江: "参考",
      堀江2nd: "参考",
      楽々園: "参考",
      福島: "不合格",
      高槻: "不合格",
      姪浜: "不合格",
      土橋: "不合格",
      春日: "参考",
      岡本: "参考",
      本通: "参考",
      下伊福: "参考",
    });
  });

  it("LP注記に取得日時が無い店は共通の出典行を出す", () => {
    const lp = CURRENT_ADS_DIAGNOSIS.sources.find((s) => s.id === "lp")!;
    const common = `${lp.label} · ${lp.fetchedAt}`;
    expect(common).toBe("LP Clarity「モネ集客総合」スマホ過去30日 · 2026-11-29 08:46");

    for (const store of CURRENT_ADS_DIAGNOSIS.stores) {
      const lines = lpMetricLines(store, common);
      expect(lines.value).toBe(`${store.lpReachPct}% ${store.lpNote}`);
      expect(lines.source).toBe(common);
    }

    expect(lpMetricLines({ lpReachPct: 26.47, lpNote: "参考" }, common)).toEqual({
      value: "26.47% 参考",
      source: common,
    });
    expect(lpMetricLines({ lpReachPct: 22.06, lpNote: "不合格" }, common)).toEqual({
      value: "22.06% 不合格",
      source: common,
    });
    const dated = "Clarity『モネ集客総合』スマホ過去30日・2026-11-28 21:40頃取得";
    expect(lpMetricLines({ lpReachPct: 23.13, lpNote: dated }, common)).toEqual({
      value: `23.13% ${dated}`,
      source: "",
    });
  });

  it("A/B/Cは登録単価とカット空き、LPは40%で決まる。堀江2ndは枠不足のAのまま", () => {
    // ルール文と同じしきい値。LPが40%未満でも、¥600超かつカット5枠以下はAが先。
    const gradeOf = (store: { costPerRegYen: number; slotsCut: number | null }) => {
      if (store.costPerRegYen <= 600) return "C" as const;
      if (store.slotsCut != null && store.slotsCut <= 5) return "A" as const;
      return "B" as const;
    };
    const lpOf = (pct: number | null): "合格" | "LP見直し" | null => {
      if (pct == null) return null;
      return pct >= 40 ? "合格" : "LP見直し";
    };
    expect(CURRENT_ADS_DIAGNOSIS.rules.join("\n")).toContain("40%以上で合格");
    expect(CURRENT_ADS_DIAGNOSIS.rules.join("\n")).toContain("¥600");
    expect(CURRENT_ADS_DIAGNOSIS.rules.join("\n")).toContain("5枠以下");

    for (const store of CURRENT_ADS_DIAGNOSIS.stores) {
      expect(store.grade).toBe(gradeOf(store));
    }
    const second = CURRENT_ADS_DIAGNOSIS.stores.find((s) => s.name === "堀江2nd")!;
    expect(gradeOf(second)).toBe("A");
    expect(second.grade).toBe("A");
    expect(second.action).toBe("予約枠を増やす");
    expect(second.costPerRegYen).toBe(1088);
    expect(second.slotsCut).toBe(2);
    expect(lpOf(second.lpReachPct)).toBe("LP見直し");
    const passed = CURRENT_ADS_DIAGNOSIS.stores.filter((s) => lpOf(s.lpReachPct) === "合格").map((s) => s.name);
    expect(passed).toEqual(["本通"]);
  });

  it("全店合計は診断の記載どおり。院別の合計と一致する", () => {
    expect(CURRENT_ADS_DIAGNOSIS.totals).toEqual({
      spendYen: 584525,
      leads: 2917,
      lineReg: 1034,
      costPerRegYen: 565,
      regRatePct: 35,
    });
    const sum = (pick: (store: (typeof stores)[number]) => number) => stores.reduce((acc, store) => acc + pick(store), 0);
    expect(sum((store) => store.spendYen)).toBe(584525);
    expect(sum((store) => store.leads)).toBe(2917);
    expect(sum((store) => store.lineReg)).toBe(1034);
  });
});
