/**
 * T5・R12・R13・R14。フィクスチャに人の名前は置かない。
 * 画面の集計は比べる側だけが呼ぶ。
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { STORE_MASTER } from "../client/src/data/storeMaster";
import { TASK_LOG, TASK_LOG_SYNCED_AT } from "../client/src/data/taskLog";
import snapshot from "../client/src/data/recruitSummary.json";
import { summarizeRecruit, type RecruitSnapshot } from "../client/src/lib/recruitSummary";
import { summarizeTasks } from "../client/src/lib/taskSummary";
import {
  jstMonth,
  jstYmd,
  openedStoreCount,
  recruitCellTotal,
  recruitStageCounts,
  taskLamps,
} from "../scripts/verify/independentNotionSmall";
import { VERIFY_ROW_IDS } from "../scripts/verify/items";

const snap = snapshot as RecruitSnapshot;

describe("T5・R12・R13・R14（本番の照合には入れない）", () => {
  it("画面のロジックを import せず、本番の書き出しにも入らない", () => {
    const src = readFileSync("scripts/verify/independentNotionSmall.ts", "utf8");
    expect(src).not.toMatch(/from ["']@\//);
    expect(src).not.toMatch(/from ["'].*client\/src\/lib/);
    expect(readFileSync("scripts/verify/run.ts", "utf8")).not.toContain("independentNotionSmall");
    expect(readFileSync("scripts/verify/evaluate.ts", "utf8")).not.toContain("independentNotionSmall");
    expect(VERIFY_ROW_IDS).toHaveLength(99);
  });

  it("フィクスチャ: 件数の合計・段階・開店日・ランプ", () => {
    expect(recruitCellTotal([{ stage: "入社済", count: 2 }, { stage: "", count: 1 }])).toBe(3);
    expect(recruitStageCounts([{ stage: "入社済", count: 2 }, { stage: " 入社済 ", count: 1 }])).toEqual({ 入社済: 3 });
    const stores = [
      { name: "テスト院", area: "東エリア", openedOn: "2020-01-01" },
      { name: "未来院", area: "東エリア", openedOn: "2099-01-01" },
      { name: "未定院", area: "東エリア", openedOn: null },
    ];
    expect(openedStoreCount(stores, "2026-12-02")).toBe(1);
    const lamps = taskLamps(
      [{ at: "2026-12-02T07:37:00+09:00", task: "サロンボード取得", result: "成功" }],
      new Date("2026-12-02T03:00:00.000Z"),
    );
    expect(lamps["02"]).toBe("green");
    expect(lamps["01"]).toBe("red");
  });

  it("写しと画面の計算が同じ", () => {
    const month = jstMonth(snap.syncedAt);
    const cells = snap.cells.map((c) => ({ stage: c.stage, count: c.count }));
    const total = recruitCellTotal(cells);
    const screen = summarizeRecruit(snap, STORE_MASTER.map((s) => s.name));
    expect(total).toBe(snap.rowCount);
    expect(total).toBe(screen.counted);
    const stages = recruitStageCounts(cells);
    for (const row of screen.byStage) {
      expect(stages[row.stage] ?? 0).toBe(row.count);
    }
    const asOf = jstYmd(snap.syncedAt);
    const opened = openedStoreCount(STORE_MASTER, asOf);
    const screenOpened = STORE_MASTER.filter((s) => {
      const openedOn = (s.openedOn || "").slice(0, 10);
      return Boolean(s.name && s.area && openedOn && openedOn <= asOf);
    }).length;
    expect(opened).toBe(screenOpened);
    const lamps = taskLamps(TASK_LOG, new Date(TASK_LOG_SYNCED_AT));
    const screenLamps = summarizeTasks(TASK_LOG, [], new Date(TASK_LOG_SYNCED_AT));
    const logNames = ["HPBブログ 原稿づくり", "サロンボード取得", "L Message集計", "ブログ公開", "口コミ返信", "HPBブログ 予約登録"];
    logNames.forEach((name, index) => {
      const slot = String(index + 1).padStart(2, "0");
      expect(lamps[slot]).toBe(screenLamps.find((s) => s.def.name === name)?.lamp);
    });
    expect(month).toMatch(/^\d{4}-\d{2}$/);
  });
});
