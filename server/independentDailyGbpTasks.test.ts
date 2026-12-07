import { describe, it, expect } from "vitest";
import { evaluateIndependentDailyGbpTasks } from "../scripts/verify/independentDailyGbpTasks";
import { independentGbpViews, independentTaskViews } from "../scripts/verify/independentGbpTasks";
import { evaluate, expectedGbpFields } from "../scripts/verify/evaluate";
import { VERIFY_ROW_IDS } from "../scripts/verify/items";
const syncedAt = "2026-12-02T03:00:00Z";
const asOf = new Date(syncedAt);
const rows = { gbp: [], tasks: [] };
function emptyScreen() {
  return { syncedAt, gbp: independentGbpViews([], asOf), tasks: independentTaskViews([], asOf) };
}

describe("daily replacement boundary", () => {
  it("shows the same timestamp's photo error for either source ordering without changing metrics", () => {
    const captured = new Date("2026-12-03T01:04:10Z");
    const gbp = [
      { at: "2026-12-03T10:00:00+09:00", store: "本通り院", result: "公開", kind: "投稿" },
      { at: "2026-12-03T01:00:00Z", store: "本通り院", result: "エラー", kind: "写真" },
      { at: "2026-11-30T10:02:00+09:00", store: "本通り院", result: "公開", kind: "写真" },
    ];
    const forward = expectedGbpFields(gbp, captured)["02"];
    const reverse = [...gbp].reverse();
    expect(forward).toEqual({ posts: "1", photos: "1", lastPost: gbp[0].at, lastPhoto: gbp[2].at, state: "直近がエラー（写真）" });
    expect(expectedGbpFields(reverse, captured)["02"]).toEqual(forward);
    expect(independentGbpViews(gbp, captured)["02"]).toEqual(forward);
    expect(independentGbpViews(reverse, captured)["02"]).toEqual(forward);
  });
  it("runs the independent row comparison through the real daily entry point and preserves freshness checks", () => {
    const screen = { ...emptyScreen(), storeCount: null };
    screen.gbp["01"].posts = "99";
    const tasks = [{ at: "2026-12-02T05:00:00Z", task: "ブログ公開", result: "成功", count: 1, reason: "" }];
    const results = evaluate({ ...rows, stores: null, tasks }, screen, asOf);
    expect(results.map(({ id }) => id)).toEqual(VERIFY_ROW_IDS);
    const problems = results.filter(({ status }) => status === "mismatch").map(({ id }) => id);
    expect(problems).toEqual(["G1.01", "sync.task-snapshot"]);
  });

  it("preserves every public G and T row ID once and projects statuses only", () => {
    const results = evaluateIndependentDailyGbpTasks(rows, emptyScreen());
    expect(results).toHaveLength(79);
    expect(results.map(({ id }) => id).sort()).toEqual(VERIFY_ROW_IDS.filter((id) => /^[GT]\d\./.test(id)).sort());
    expect(results.every((result) => result.status === "match" && Object.keys(result).length === 2)).toBe(true);
  });
  it("reports a changed G count and missing T slot distinctly from true zero", () => {
    const screen = emptyScreen();
    screen.gbp["01"].posts = "99";
    delete screen.tasks["01"];
    const results = evaluateIndependentDailyGbpTasks(rows, screen);
    expect(results.filter(({ status }) => status === "mismatch")).toEqual([{ id: "G1.01", status: "mismatch" }]);
    expect(results.filter(({ status }) => status === "nodata")).toHaveLength(4);
  });
  it("does not compare absent inputs or an invalid DOM revision", () => {
    expect(evaluateIndependentDailyGbpTasks(rows, { ...emptyScreen(), syncedAt: "invalid" }).every(({ status }) => status === "nodata")).toBe(true);
    expect(evaluateIndependentDailyGbpTasks({ gbp: null, tasks: [] }, emptyScreen()).filter(({ status }) => status === "nodata")).toHaveLength(55);
  });
  it("excludes a Notion post recorded after the DOM snapshot", () => {
    const gbp = [{ at: "2026-12-02T03:00:01Z", store: "春日院", result: "成功", kind: "投稿" }];
    const results = evaluateIndependentDailyGbpTasks({ ...rows, gbp }, emptyScreen());
    expect(results.every(({ status }) => status === "match")).toBe(true);
  });
});
