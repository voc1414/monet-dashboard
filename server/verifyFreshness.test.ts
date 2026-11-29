import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  formatVerifyTime,
  isVerifyStale,
  parseVerifyFile,
  verifyBanner,
  VERIFY_STALE_MS,
} from "../client/src/lib/verifyFreshness";
import { publicText, toPublicResult } from "../scripts/verify/compare";
import { evaluate, expectedTaskLamps, lastMonthYm, openedStores, type ScreenData, type SourceData } from "../scripts/verify/evaluate";
import { failureKey, issueBody, keyFromBody } from "../scripts/verify/issue";
import { VERIFY_ITEMS } from "../scripts/verify/items";

const NOW = new Date("2026-11-29T00:00:00.000Z");

describe("照合結果の表示", () => {
  it("ちょうど26時間はまだ赤にせず、1ミリ秒過ぎたら赤にする", () => {
    const now = new Date("2026-11-29T23:17:00.000Z");
    const exact = new Date(now.getTime() - VERIFY_STALE_MS).toISOString();
    expect(isVerifyStale(exact, now)).toBe(false);
    expect(isVerifyStale(new Date(now.getTime() - VERIFY_STALE_MS - 1).toISOString(), now)).toBe(true);
    expect(isVerifyStale(null, now)).toBe(true);
  });

  it("時刻は日本時間で、問題が無いときは時刻だけ、止まったり合わないときは赤の文言だけ", () => {
    expect(formatVerifyTime("2026-11-29T23:17:00.000Z")).toBe("11/30 08:17");
    const fresh = new Date(NOW.getTime() - 60 * 60 * 1000).toISOString();
    const ok = verifyBanner({
      checkedAt: fresh,
      items: VERIFY_ITEMS.map((item) => ({ id: item.id, status: "match" as const })),
    }, NOW);
    expect(ok.tone).toBe("quiet");
    expect(ok.lines).toEqual(["照合 11/29 08:00 時点"]);
    const bad = verifyBanner({
      checkedAt: fresh,
      items: [
        { id: "store.open-count", status: "mismatch" },
        { id: "store.area-count", status: "nodata" },
        { id: "task.gbp", status: "match" },
      ],
    }, NOW);
    expect(bad.tone).toBe("red");
    expect(bad.lines).toEqual(["不一致 1件・データなし 1件（11/29 08:00 時点）"]);
    expect(verifyBanner(null, NOW).lines).toEqual(["照合結果を読めません"]);
    expect(verifyBanner({ checkedAt: null, items: [] }, NOW).lines).toEqual(["照合結果がまだありません"]);
  });

  it("壊れたJSONは読まず、余分な項目は捨てる", () => {
    const parsed = parseVerifyFile({
      checkedAt: "2026-11-29T00:00:00.000Z",
      items: [{ id: "store.open-count", status: "match", name: "STORE_A" }],
    });
    expect(parsed?.items).toEqual([{ id: "store.open-count", status: "match" }]);
    expect(JSON.stringify(parsed)).not.toContain("STORE_A");
    expect(parseVerifyFile({ checkedAt: "not-a-date", items: [] })).toBeNull();
    expect(parseVerifyFile({ checkedAt: "2026-11-29T00:00:00.000Z", items: [{ id: "store.open-count", status: "weird" }] })).toBeNull();
  });
});

describe("照合ジョブ", () => {
  const syncedAt = "2026-11-28T22:00:00.000Z";

  function source(): SourceData {
    return {
      stores: [
        { name: "STORE_A", area: "東エリア", openedOn: "2020-01-01" },
        { name: "STORE_FUTURE", area: "東エリア", openedOn: "2026-11-20" },
        { name: "STORE_UNOPENED", area: "西エリア", openedOn: null },
      ],
      tasks: [{ at: "2026-11-28T07:39:00+09:00", task: "サロンボード取得", result: "成功", count: 14 }],
      gbp: [],
    };
  }

  it("先月までに開店した店だけを数える", () => {
    expect(lastMonthYm(NOW)).toBe("2026-10");
    expect(lastMonthYm(new Date("2026-11-29T15:00:00.000Z"))).toBe("2026-10");
    expect(lastMonthYm(new Date("2026-12-01T00:00:00.000Z"))).toBe("2026-11");
    const opened = openedStores(source().stores!, NOW);
    expect(opened.names).toEqual(["STORE_A"]);
    expect(opened.areas).toEqual(["東エリア"]);
  });

  it("結果JSONとIssue本文に、比べた値を出さない", () => {
    const src = source();
    const lamps = expectedTaskLamps(src.tasks!, src.gbp!, new Date(syncedAt));
    const screen: ScreenData = {
      stores: { names: ["STORE_B"], areas: ["東エリア"] },
      syncedAt,
      tasks: { ...lamps, "task.salonboard": lamps["task.salonboard"] === "green" ? "red" : "green" },
      gbp: {},
    };
    const items = evaluate(src, screen, NOW);
    const text = publicText(toPublicResult("2026-11-29T00:00:00.000Z", items));
    expect(text).toBeTruthy();
    expect(text).not.toContain("STORE_A");
    expect(text).not.toContain("STORE_B");
    expect(text).not.toContain("STORE_FUTURE");
    expect(text).not.toContain("14");
    expect(text).not.toContain("堀江");
    expect(text).toContain("store.open-count");
    const body = issueBody("2026-11-29T00:00:00.000Z", items, "result");
    expect(body).not.toContain("堀江");
    expect(body).not.toContain("STORE_");
    expect(body).toContain("checkedAt: 2026-11-29T00:00:00.000Z");
    expect(body).toMatch(/store\.open-set mismatch/);
    const later = issueBody("2026-11-30T00:00:00.000Z", items, "result");
    expect(failureKey(items, "result")).toBe(keyFromBody(later));
    expect(keyFromBody(body)).toBe(keyFromBody(later));
  });

  it("元データか画面が読めなければデータなし", () => {
    const items = evaluate({ stores: null, tasks: null, gbp: null }, { stores: null, syncedAt: null, tasks: null, gbp: null }, NOW);
    expect(items).toHaveLength(VERIFY_ITEMS.length);
    expect(items.every((item) => item.status === "nodata")).toBe(true);
    expect(publicText(toPublicResult("2026-11-29T00:00:00.000Z", items))).toContain('"status": "nodata"');
  });

  it("画面の赤表示と、値を出さないワークフローになっている", () => {
    const ui = readFileSync("client/src/components/VerifyFreshness.tsx", "utf8");
    expect(ui).toContain("text-red-700");
    expect(ui).toContain("border-red-200");
    expect(ui).not.toContain("text-emerald");
    const yml = readFileSync(".github/workflows/verify.yml", "utf8");
    expect(yml).toContain("secrets.NOTION_TOKEN");
    expect(yml).not.toContain("upload-artifact");
    expect(yml).not.toMatch(/ntn_/);
    expect(yml).not.toContain("echo \"$NOTION");
  });
});
