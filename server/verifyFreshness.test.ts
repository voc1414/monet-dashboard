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
import { evaluate, expectedGbpFields, expectedTaskFields, groupCoverage, lastMonthYm, minuteKey, openedStores, type ScreenData, type SourceData } from "../scripts/verify/evaluate";
import { failureKey, issueBody, keyFromBody } from "../scripts/verify/issue";
import { VERIFY_GROUPS, VERIFY_ROW_IDS } from "../scripts/verify/items";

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
      items: VERIFY_ROW_IDS.map((id) => ({ id, status: "match" as const })),
    }, NOW);
    expect(ok.tone).toBe("quiet");
    expect(ok.lines).toEqual(["照合 11/29 08:00 時点"]);
    const bad = verifyBanner({
      checkedAt: fresh,
      items: [
        { id: "H1", status: "mismatch" },
        { id: "G1.01", status: "nodata" },
        { id: "T1.01", status: "match" },
      ],
    }, NOW);
    expect(bad.tone).toBe("red");
    expect(bad.lines).toEqual(["不一致 1件・データなし 1件（11/29 08:00 時点）"]);
    const gap = verifyBanner({
      checkedAt: fresh,
      items: [{ id: "meta.account", status: "unconnected" }],
    }, NOW);
    expect(gap.tone).toBe("red");
    expect(gap.lines).toEqual(["未接続 1件（11/29 08:00 時点）"]);
    expect(verifyBanner(null, NOW).lines).toEqual(["照合結果を読めません"]);
    expect(verifyBanner({ checkedAt: null, items: [] }, NOW).lines).toEqual(["照合結果がまだありません"]);
  });

  it("壊れたJSONは読まず、余分な項目は捨てる", () => {
    const parsed = parseVerifyFile({
      checkedAt: "2026-11-29T00:00:00.000Z",
      items: [{ id: "H1", status: "match", name: "STORE_A" }],
    });
    expect(parsed?.items).toEqual([{ id: "H1", status: "match" }]);
    expect(JSON.stringify(parsed)).not.toContain("STORE_A");
    expect(parseVerifyFile({ checkedAt: "not-a-date", items: [] })).toBeNull();
    expect(parseVerifyFile({ checkedAt: "2026-11-29T00:00:00.000Z", items: [{ id: "H1", status: "weird" }] })).toBeNull();
    expect(parseVerifyFile({ checkedAt: "2026-11-29T00:00:00.000Z", items: [{ id: "meta.account", status: "unconnected" }] })?.items).toEqual([
      { id: "meta.account", status: "unconnected" },
    ]);
    expect(parseVerifyFile({ checkedAt: "2026-11-29T00:00:00.000Z", items: [{ id: "store.open-count", status: "match" }] })).toBeNull();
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
      tasks: [{ at: "2026-11-28T07:39:00+09:00", task: "サロンボード取得", result: "要確認", count: 14, reason: "REASON_TOKEN" }],
      gbp: [],
    };
  }

  it("先月までに開店した店だけを数え、時刻は分までで比べる", () => {
    expect(lastMonthYm(NOW)).toBe("2026-10");
    expect(lastMonthYm(new Date("2026-11-29T15:00:00.000Z"))).toBe("2026-10");
    expect(lastMonthYm(new Date("2026-12-01T00:00:00.000Z"))).toBe("2026-11");
    const opened = openedStores(source().stores!, NOW);
    expect(opened.names).toEqual(["STORE_A"]);
    expect(minuteKey("2026-11-28T07:39:40+09:00")).toBe(minuteKey("2026-11-28T07:39:05+09:00"));
    expect(minuteKey("2026-11-28T07:40:00+09:00")).not.toBe(minuteKey("2026-11-28T07:39:00+09:00"));
  });

  it("結果JSONとIssue本文に、比べた値を出さない", () => {
    const src = source();
    const synced = new Date(syncedAt);
    const screen: ScreenData = {
      storeCount: 9,
      syncedAt,
      gbp: expectedGbpFields(src.gbp!, synced),
      tasks: expectedTaskFields(src.tasks!, synced),
    };
    screen.tasks!["02"] = { ...screen.tasks!["02"], count: "987654", reason: "REASON_TOKEN" };
    const items = evaluate(src, screen, NOW);
    const text = publicText(toPublicResult("2026-11-29T00:00:00.000Z", items));
    expect(text).toBeTruthy();
    expect(text).not.toContain("STORE_A");
    expect(text).not.toContain("REASON_TOKEN");
    expect(text).not.toContain("987654");
    expect(text).not.toContain("院");
    expect(text).toContain("\"H1\"");
    const body = issueBody("2026-11-29T00:00:00.000Z", items, "result");
    expect(body).not.toContain("STORE_");
    expect(body).not.toContain("REASON_TOKEN");
    expect(body).not.toContain("987654");
    expect(body).toContain("checkedAt: 2026-11-29T00:00:00.000Z");
    expect(body).toMatch(/H1 mismatch/);
    expect(body).toMatch(/T3\.02 mismatch/);
    const later = issueBody("2026-11-30T00:00:00.000Z", items, "result");
    expect(failureKey(items, "result")).toBe(keyFromBody(later));
    expect(keyFromBody(body)).toBe(keyFromBody(later));
    const coverage = groupCoverage(items);
    expect(coverage.H1).toBe("full");
    expect(coverage.G1).toBe("full");
    expect(coverage["meta.token-expiry"]).toBe("full");
    expect(coverage["meta.account"]).toBe("none");
    expect(VERIFY_GROUPS.filter((group) => group !== "meta.account").every((group) => coverage[group] === "full")).toBe(true);
  });

  it("写しより後の行は比べず、90分を超えた新しさだけを遅れにする", () => {
    const syncedAt = "2026-11-29T01:06:15.860Z";
    const synced = new Date(syncedAt);
    const oldRow = { at: "2026-11-28T13:30:00.000+09:00", task: "L Message集計", result: "成功", count: 24, reason: "" };
    const screen = {
      storeCount: 1,
      syncedAt,
      gbp: expectedGbpFields([], synced),
      tasks: expectedTaskFields([oldRow], synced),
    };
    const late = { at: "2026-11-29T13:30:00.000+09:00", task: "L Message集計", result: "要確認", count: 19, reason: "REASON_TOKEN" };
    const lateItems = evaluate({ stores: source().stores, tasks: [oldRow, late], gbp: [] }, screen, NOW);
    expect(lateItems.find((item) => item.id === "T1.03")?.status).toBe("match");
    expect(lateItems.find((item) => item.id === "T2.03")?.status).toBe("match");
    expect(lateItems.find((item) => item.id === "T3.03")?.status).toBe("match");
    expect(lateItems.find((item) => item.id === "sync.task-snapshot")?.status).toBe("mismatch");
    expect(JSON.stringify(toPublicResult(syncedAt, lateItems))).not.toContain("REASON_TOKEN");
    const soon = { at: "2026-11-29T01:20:00.000Z", task: "L Message集計", result: "要確認", count: 1, reason: "SOON_TOKEN" };
    const soonItems = evaluate({ stores: source().stores, tasks: [oldRow, soon], gbp: [] }, screen, NOW);
    expect(soonItems.find((item) => item.id === "T1.03")?.status).toBe("match");
    expect(soonItems.find((item) => item.id === "sync.task-snapshot")?.status).toBe("match");
    const edge = { ...late, at: new Date(synced.getTime() + 90 * 60 * 1000).toISOString(), reason: "EDGE_TOKEN" };
    const over = { ...late, at: new Date(synced.getTime() + 90 * 60 * 1000 + 1).toISOString(), reason: "OVER_TOKEN" };
    expect(evaluate({ stores: source().stores, tasks: [oldRow, edge], gbp: [] }, screen, NOW).find((item) => item.id === "sync.task-snapshot")?.status).toBe("match");
    expect(evaluate({ stores: source().stores, tasks: [oldRow, over], gbp: [] }, screen, NOW).find((item) => item.id === "sync.task-snapshot")?.status).toBe("mismatch");
  });

  it("元データか画面が読めなければデータなし", () => {
    const items = evaluate(
      { stores: null, tasks: null, gbp: null },
      { storeCount: null, syncedAt: null, tasks: null, gbp: null },
      NOW,
    );
    expect(items).toHaveLength(VERIFY_ROW_IDS.length);
    expect(items.filter((item) => item.id !== "meta.token-expiry" && item.id !== "meta.account").every((item) => item.status === "nodata")).toBe(true);
    expect(items.find((item) => item.id === "meta.token-expiry")?.status).toBe("match");
    expect(items.find((item) => item.id === "meta.account")?.status).toBe("unconnected");
    const coverage = groupCoverage(items);
    expect(coverage["meta.token-expiry"]).toBe("full");
    expect(VERIFY_GROUPS.filter((group) => group !== "meta.token-expiry").every((group) => coverage[group] === "none")).toBe(true);
    expect(publicText(toPublicResult("2026-11-29T00:00:00.000Z", items))).toContain('"status": "nodata"');
  });

  it("画面の赤表示と、値を出さないワークフローになっている", () => {
    const ui = readFileSync("client/src/components/VerifyFreshness.tsx", "utf8");
    expect(ui).toContain("text-red-700");
    expect(ui).toContain("border-red-200");
    expect(ui).not.toContain("text-emerald");
    const yml = readFileSync(".github/workflows/verify.yml", "utf8");
    expect(yml).toContain("secrets.NOTION_TOKEN");
    expect(yml).toContain("secrets.META_ACCESS_TOKEN");
    expect(yml).not.toContain("echo \"$META");
    expect(yml).not.toContain("upload-artifact");
    expect(yml).not.toMatch(/ntn_/);
    expect(yml).not.toContain("echo \"$NOTION");
  });
});
