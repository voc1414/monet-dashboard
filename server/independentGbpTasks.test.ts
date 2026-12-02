/**
 * G1〜G5 / T1〜T4 の別計算。画面の関数は比べる側だけが呼ぶ。
 * フィクスチャの店名はテスト用。人の名前は書かない。
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GBP_HISTORY } from "../client/src/data/gbpHistory";
import { TASK_LOG, TASK_LOG_SYNCED_AT } from "../client/src/data/taskLog";
import { expectedGbpFields, expectedTaskFields, rowsAtOrBefore } from "../scripts/verify/evaluate";
import {
  dryRunCounts,
  dryRunMismatches,
  independentGbpViews,
  independentTaskViews,
  jstMonth,
  rowsAtOrBefore as indyRowsAtOrBefore,
  type IndGbpRow,
  type IndTaskRow,
} from "../scripts/verify/independentGbpTasks";
import { VERIFY_ROW_IDS } from "../scripts/verify/items";

const SYNCED = new Date("2026-12-02T03:00:00.000Z");

describe("別計算の G・T（本番の照合には入れない）", () => {
  it("画面のコードを import せず、本番の書き出しにも入らない", () => {
    const src = readFileSync("scripts/verify/independentGbpTasks.ts", "utf8");
    expect(src).not.toMatch(/from ["']@\//);
    expect(src).not.toMatch(/client\/src/);
    expect(src).not.toMatch(/from ["']\.\/(evaluate|items|run)["']/);
    expect(readFileSync("scripts/verify/run.ts", "utf8")).not.toContain("independentGbpTasks");
    expect(readFileSync("scripts/verify/evaluate.ts", "utf8")).not.toContain("independentGbpTasks");
    expect(readFileSync(".github/workflows/verify.yml", "utf8")).not.toContain("independentGbpTasks");
    expect(VERIFY_ROW_IDS).toHaveLength(99);
    expect(VERIFY_ROW_IDS).not.toContain("G0");
  });

  it("フィクスチャで投稿数・状態・件数を自分で計算する", () => {
    const gbp: IndGbpRow[] = [
      { at: "2026-12-01T01:05:00.000Z", store: "春日院", kind: "投稿", result: "公開" },
      { at: "2026-12-01T01:06:00.000Z", store: "春日院", kind: "写真", result: "公開" },
    ];
    const tasks: IndTaskRow[] = [
      { at: "2026-12-02T07:37:00+09:00", task: "サロンボード取得", result: "成功", count: 15, reason: "" },
    ];
    const g = independentGbpViews(gbp, SYNCED);
    const t = independentTaskViews(tasks, SYNCED);
    expect(g["01"]).toEqual({
      posts: "1",
      photos: "1",
      lastPost: "2026-12-01T01:05:00.000Z",
      lastPhoto: "2026-12-01T01:06:00.000Z",
      state: "予定どおり",
    });
    expect(g["02"]?.state).toBe("投稿が2日遅れ（11/30(月) 10:00 から）・写真が2日遅れ（11/30(月) 10:00 から）");
    expect(g["02"]?.posts).toBe("0");
    expect(t["01"]?.state).toBe("5日遅れ（11/27(金) 06:00 から）");
    expect(t["02"]).toMatchObject({ state: "成功", count: "15", reason: "", at: "2026-12-02T07:37:00+09:00" });
    expect(t["06"]?.state).toBe("6日遅れ（11/26(木) 20:00 から）");

    const currentGbp = expectedGbpFields(gbp, SYNCED);
    const currentTasks = expectedTaskFields(tasks, SYNCED);
    const mismatches = dryRunMismatches(currentGbp, currentTasks, g, t, SYNCED);
    expect(mismatches).toEqual([]);
    expect(jstMonth(SYNCED)).toBe("2026-12");
  });

  it("写し（匿名で読める元データ）では、今の計算と別計算が同じ項目になる", () => {
    const synced = new Date(TASK_LOG_SYNCED_AT);
    const gbp = indyRowsAtOrBefore(GBP_HISTORY, synced);
    const tasks = indyRowsAtOrBefore(TASK_LOG, synced);
    const currentGbp = expectedGbpFields(gbp, synced);
    const currentTasks = expectedTaskFields(tasks, synced);
    const nextGbp = independentGbpViews(gbp, synced);
    const nextTasks = independentTaskViews(tasks, synced);
    const mismatches = dryRunMismatches(currentGbp, currentTasks, nextGbp, nextTasks, synced);
    for (const row of mismatches) {
      expect(Object.keys(row).sort()).toEqual(["id", "month", "store"]);
      expect(row.id).toMatch(/^[GT][1-5]\.\d{2}$/);
    }
    expect(rowsAtOrBefore(gbp, synced)).toHaveLength(gbp.length);
    expect(dryRunCounts(mismatches).G1.checked).toBe(11);
    expect(dryRunCounts(mismatches).T1.checked).toBe(6);
    expect(mismatches).toEqual([]);
  });
});
