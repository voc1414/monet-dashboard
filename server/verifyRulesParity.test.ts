import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { summarize } from "../client/src/lib/gbpSummary";
import { summarizeTasks, type TaskLogEntry } from "../client/src/lib/taskSummary";
import { evaluate } from "../scripts/verify/evaluate";
import { copyAtFromText, shownCount, shownReason, summarizeGbp, summarizeLog } from "../scripts/verify/rules/view";

const syncedAt = new Date("2026-12-04T01:00:00.000Z");

describe("画面の計算をimportせずに同じ結果になる", () => {
  it("Googleマップと自動タスクの表示が、画面側の関数と同じ", () => {
    const gbp = [
      { at: "2026-11-01T01:00:00.000Z", store: "春日院", kind: "投稿", result: "公開", theme: "", text: "", photoUrl: "", link: "", reason: "" },
      { at: "2026-12-03T01:00:00.000Z", store: "春日院", kind: "投稿", result: "公開", theme: "", text: "", photoUrl: "", link: "", reason: "" },
      { at: "2026-12-03T01:05:00.000Z", store: "春日院", kind: "写真", result: "停止", theme: "", text: "", photoUrl: "", link: "", reason: "" },
    ];
    const fromScreen = summarize(gbp, syncedAt);
    const fromVerify = summarizeGbp(gbp, syncedAt);
    expect(fromVerify.map((row) => [row.posts, row.photos, row.lastPost ?? "", row.lastPhoto ?? "", row.label])).toEqual(
      fromScreen.map((row) => [row.posts, row.photos, row.lastPost ?? "", row.lastPhoto ?? "", row.label]),
    );

    const log: TaskLogEntry[] = [
      { at: "2026-12-03T04:30:00.000Z", task: "サロンボード取得", result: "成功", count: 14, reason: "" },
      { at: "2026-12-03T04:39:00.000Z", task: "L Message集計", result: "要確認", count: null, reason: "確認" },
    ];
    const screenTasks = summarizeTasks(log, [], syncedAt).filter((row) => row.def.source === "log");
    const verifyTasks = summarizeLog(log, syncedAt);
    expect(verifyTasks.map((row) => row.name)).toEqual(screenTasks.map((row) => row.def.name));
    expect(verifyTasks.map((row) => [row.label, row.latest?.at ?? "", row.next ?? "", shownCount(row), shownReason(row)])).toEqual(
      screenTasks.map((row) => [
        row.label,
        row.latest?.at ?? "",
        row.next ?? "",
        row.latest?.count != null && row.label === row.latest.result && row.latest.result === "成功" ? String(row.latest.count) : "",
        row.latest?.reason && row.latest.result !== "成功" ? row.latest.reason : "",
      ]),
    );
  });

  it("取り込み時刻は完全一致だけを一致にし、ファイルに無ければ未接続", () => {
    const copyAt = "2026-11-29T01:06:15.860Z";
    const screen = { storeCount: null, syncedAt: copyAt, tasks: null, gbp: null };
    const source = { stores: null, tasks: null, gbp: null };
    expect(evaluate(source, { ...screen, syncedAt: null }, syncedAt, copyAt).find((item) => item.id === "T5")?.status).toBe("nodata");
    expect(evaluate(source, screen, syncedAt, copyAt).find((item) => item.id === "T5")?.status).toBe("match");
    expect(evaluate(source, { ...screen, storeCount: 1, tasks: {}, gbp: {} }, syncedAt, `${copyAt}Z`).find((item) => item.id === "T5")?.status).toBe("mismatch");
    expect(copyAtFromText('export const TASK_LOG_SYNCED_AT = "2026-11-29T01:06:15.860Z";\n')).toBe(copyAt);
    expect(copyAtFromText(readFileSync("client/src/data/taskLog.ts", "utf8"))).toBe(copyAt);
    const job = readFileSync("scripts/verify/evaluate.ts", "utf8");
    expect(job).not.toMatch(/@\/lib\/(gbpSummary|taskSummary)/);
  });
});
