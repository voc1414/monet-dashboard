import type { ItemResult, ScreenData, SourceData } from "./evaluate";
import { GBP_SLOTS, TASK_SLOTS } from "./items";
import { dryRunMismatches, independentGbpViews, independentTaskViews, rowsAtOrBefore } from "./independentGbpTasks";

// Compare Notion originals, not frontend helpers, against the DOM at its snapshot.
export function evaluateIndependentDailyGbpTasks(
  source: Pick<SourceData, "gbp" | "tasks">,
  screen: Pick<ScreenData, "syncedAt" | "gbp" | "tasks">,
): ItemResult[] {
  const stamp = Date.parse(screen.syncedAt ?? "");
  const syncedAt = Number.isFinite(stamp) ? new Date(stamp) : null;
  const gbp = syncedAt && source.gbp !== null ? independentGbpViews(rowsAtOrBefore(source.gbp, syncedAt), syncedAt) : {};
  const tasks = syncedAt && source.tasks !== null ? independentTaskViews(rowsAtOrBefore(source.tasks, syncedAt), syncedAt) : {};
  const mismatches = new Set(syncedAt
    ? dryRunMismatches(screen.gbp, screen.tasks, gbp, tasks, syncedAt).map(({ id }) => id)
    : []);
  const output: ItemResult[] = [];
  for (const slot of GBP_SLOTS) {
    for (let i = 1; i <= 5; i++) {
      const id = `G${i}.${slot}`;
      output.push({ id, status: !gbp[slot] || !screen.gbp?.[slot] ? "nodata" : mismatches.has(id) ? "mismatch" : "match" });
    }
  }
  for (const slot of TASK_SLOTS) {
    for (let i = 1; i <= 4; i++) {
      const id = `T${i}.${slot}`;
      output.push({ id, status: !tasks[slot] || !screen.tasks?.[slot] ? "nodata" : mismatches.has(id) ? "mismatch" : "match" });
    }
  }
  return output;
}
