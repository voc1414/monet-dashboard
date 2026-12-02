/**
 * T5・R12・R13・R14 を写しの上で画面の計算と比べる。名前は出さない。
 */
import snapshot from "../../client/src/data/recruitSummary.json";
import { TASK_LOG_SYNCED_AT } from "../../client/src/data/taskLog";
import { fillPercent } from "../../client/src/lib/recruitMeter";
import { attachSlots } from "../../client/src/lib/recruitHeadcount";
import { summarizeRecruit, type RecruitSnapshot } from "../../client/src/lib/recruitSummary";
import { buildOpenTimeline, daysUntilOpen } from "../../client/src/lib/openTimeline";
import { daysUntil, fillPercents, masterCopies, syncedAtCheck, tokyoToday, usedOpenDate } from "./independentNotionSmall";

function tally(id: string, pairs: { ok: boolean; store: string }[]) {
  const bad = pairs.filter((p) => !p.ok);
  return {
    id,
    compared: pairs.length,
    matched: pairs.length - bad.length,
    mismatched: bad.length,
    mismatches: bad.map((p) => ({ id, store: p.store, month: "", count: 1 })),
  };
}

async function main(): Promise<void> {
  const snap = snapshot as RecruitSnapshot;
  const stores = masterCopies();
  const today = tokyoToday();
  const mine = fillPercents(snap.cells, stores);
  const summary = summarizeRecruit(snap, stores.map((s) => s.name));
  const slots = attachSlots(summary.stores, stores);
  const r12 = tally("R12", mine.map((row) => {
    const slot = slots.get(row.store);
    const screen = slot && row.store !== "店舗未定" ? fillPercent(slot) : null;
    return { ok: row.value === screen, store: row.store };
  }));
  const timeline = buildOpenTimeline(stores, summary.stores, today);
  const shown = new Map([...timeline.upcoming, ...timeline.past, ...timeline.undated].map((e) => [e.store, e]));
  const r13 = tally("R13", stores.map((s) => {
    const screen = shown.get(s.name);
    const screenDays = screen?.openedOn ? daysUntilOpen(screen.openedOn, today) : null;
    return { ok: daysUntil(s.openedOn, today) === screenDays, store: s.name };
  }));
  const r14 = tally("R14", stores.map((s) => ({
    ok: usedOpenDate(s.openedOn) === (shown.get(s.name)?.openedOn ?? null),
    store: s.name,
  })));
  const t5 = tally("T5", [{ ok: syncedAtCheck().value === TASK_LOG_SYNCED_AT, store: "" }]);
  const rows = [t5, r12, r13, r14];
  console.log(JSON.stringify({
    today,
    items: rows.map((r) => ({ id: r.id, compared: r.compared, matched: r.matched, mismatched: r.mismatched })),
    mismatches: rows.flatMap((r) => r.mismatches),
  }, null, 2));
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : "notion-dry-run-failed");
  process.exit(1);
});
