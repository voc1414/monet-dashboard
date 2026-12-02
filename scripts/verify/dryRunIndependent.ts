/**
 * 別計算と、今の照合の計算を写しの上で比べる。本番の verify.yml からは呼ばない。
 * 出すのは項目ID・店・月と件数だけ。
 */
import { GBP_HISTORY } from "../../client/src/data/gbpHistory";
import { TASK_LOG, TASK_LOG_SYNCED_AT } from "../../client/src/data/taskLog";
import { expectedGbpFields, expectedTaskFields } from "./evaluate";
import { dryRunCounts, dryRunMismatches, independentGbpViews, independentTaskViews, jstMonth, rowsAtOrBefore } from "./independentGbpTasks";

const synced = new Date(TASK_LOG_SYNCED_AT);
const gbp = rowsAtOrBefore(GBP_HISTORY, synced);
const tasks = rowsAtOrBefore(TASK_LOG, synced);
const mismatches = dryRunMismatches(
  expectedGbpFields(gbp, synced),
  expectedTaskFields(tasks, synced),
  independentGbpViews(gbp, synced),
  independentTaskViews(tasks, synced),
  synced,
);
const counts = dryRunCounts(mismatches);
console.log(JSON.stringify({ month: jstMonth(synced), counts, mismatches }, null, 2));
