/**
 * T5・R12・R13・R14 を写しの上で画面の計算と比べる。本番からは呼ばない。
 * 出すのは項目ID・月・件数だけ。
 */
import { STORE_MASTER } from "../../client/src/data/storeMaster";
import { TASK_LOG, TASK_LOG_SYNCED_AT } from "../../client/src/data/taskLog";
import snapshot from "../../client/src/data/recruitSummary.json";
import { summarizeRecruit, type RecruitSnapshot } from "../../client/src/lib/recruitSummary";
import { summarizeTasks } from "../../client/src/lib/taskSummary";
import { jstMonth, jstYmd, openedStoreCount, recruitCellTotal, recruitStageCounts, taskLamps } from "./independentNotionSmall";

const snap = snapshot as RecruitSnapshot;
const month = jstMonth(snap.syncedAt);
const cells = snap.cells.map((c) => ({ stage: c.stage, count: c.count }));
const screen = summarizeRecruit(snap, STORE_MASTER.map((s) => s.name));
const stages = recruitStageCounts(cells);
let stageDiff = 0;
for (const row of screen.byStage) {
  if ((stages[row.stage] ?? 0) !== row.count) stageDiff += 1;
}
const asOf = jstYmd(snap.syncedAt);
const opened = openedStoreCount(STORE_MASTER, asOf);
const screenOpened = STORE_MASTER.filter((s) => {
  const openedOn = (s.openedOn || "").slice(0, 10);
  return Boolean(s.name && s.area && openedOn && openedOn <= asOf);
}).length;
const lamps = taskLamps(TASK_LOG, new Date(TASK_LOG_SYNCED_AT));
const screenTasks = summarizeTasks(TASK_LOG, [], new Date(TASK_LOG_SYNCED_AT));
const names = ["HPBブログ 原稿づくり", "サロンボード取得", "L Message集計", "ブログ公開", "口コミ返信", "HPBブログ 予約登録"];
const t5bad = names.filter((name, index) => lamps[String(index + 1).padStart(2, "0")] !== screenTasks.find((s) => s.def.name === name)?.lamp).length;
const items = [
  { id: "R12", checked: 1, match: recruitCellTotal(cells) === snap.rowCount && recruitCellTotal(cells) === screen.counted ? 1 : 0 },
  { id: "R13", checked: screen.byStage.length, match: screen.byStage.length - stageDiff },
  { id: "R14", checked: 1, match: opened === screenOpened ? 1 : 0 },
  { id: "T5", checked: names.length, match: names.length - t5bad },
];
const mismatches = items.filter((i) => i.match !== i.checked).map((i) => ({ id: i.id, store: "", month, count: i.checked - i.match }));
console.log(JSON.stringify({ month, items: items.map((i) => ({ id: i.id, match: `${i.match}/${i.checked}` })), mismatches }, null, 2));
