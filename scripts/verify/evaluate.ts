/**
 * 元データから、画面に出るはずの結果を別経路で計算する。
 * 店舗の「先月までに開店している店」は画面の期間（管理者の初期値＝先月・日本時間）に合わせる。
 * 自動タスクと Googleマップのランプは、画面が使っている「写しを作った時刻」で計算する。
 * 閲覧した時刻で計算すると、取り込み前の分まで遅れになり、画面の定義とずれる。
 */

import { gbpTaskStatus, summarize, type GbpEntry } from "@/lib/gbpSummary";
import { summarizeTasks, type TaskLogEntry } from "@/lib/taskSummary";
import { compareCount, compareMap, compareSet, type ItemResult } from "./compare";
import { TASK_ITEM_IDS, TASK_NAME_TO_ID } from "./items";

export type StoreRow = { name: string; area: string; openedOn: string | null };
export type TaskRow = { at: string; task: string; result: string; count: number | null };
export type GbpRow = { at: string; store: string; kind: string; result: string };

export type SourceData = {
  stores: StoreRow[] | null;
  tasks: TaskRow[] | null;
  gbp: GbpRow[] | null;
};

export type ScreenData = {
  stores: { names: string[]; areas: string[] } | null;
  syncedAt: string | null;
  tasks: Record<string, string> | null;
  gbp: Record<string, string> | null;
};

/** 日本時間の暦で、いまの先月 "YYYY-MM"。 */
export function lastMonthYm(now: Date): string {
  const jst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  const firstOfLast = new Date(Date.UTC(jst.getUTCFullYear(), jst.getUTCMonth() - 1, 1));
  return `${firstOfLast.getUTCFullYear()}-${String(firstOfLast.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** 店舗マスタの写しと同じく、エリア名に「エリア」を足し、その月末までに開店した店だけを残す。 */
export function openedStores(rows: StoreRow[], now: Date): { names: string[]; areas: string[] } {
  const end = `${lastMonthYm(now)}-31`;
  const open = rows.filter((s) => {
    const openedOn = (s.openedOn || "").slice(0, 10);
    return Boolean(s.name && s.area && openedOn && openedOn <= end);
  });
  return {
    names: open.map((s) => s.name.trim()),
    areas: open.map((s) => s.area.trim()),
  };
}

function asTask(rows: TaskRow[]): TaskLogEntry[] {
  return rows.map((r) => ({ at: r.at, task: r.task, result: r.result, count: r.count, reason: "" }));
}

function asGbp(rows: GbpRow[]): GbpEntry[] {
  return rows.map((r) => ({
    at: r.at,
    store: r.store,
    kind: r.kind,
    result: r.result,
    theme: "",
    text: "",
    photoUrl: "",
    link: "",
    reason: "",
  }));
}

export function expectedTaskLamps(tasks: TaskRow[], gbp: GbpRow[], syncedAt: Date): Record<string, string> {
  const stores = summarize(asGbp(gbp), syncedAt);
  const status = summarizeTasks(asTask(tasks), asGbp(gbp), syncedAt).map((s) =>
    s.def.source === "gbp" ? gbpTaskStatus(s, stores, syncedAt) : s,
  );
  const out: Record<string, string> = {};
  for (const s of status) {
    const id = TASK_NAME_TO_ID[s.def.name];
    if (id) out[id] = s.lamp;
  }
  return out;
}

export function expectedGbpLamps(gbp: GbpRow[], syncedAt: Date): Record<string, string> {
  const stores = summarize(asGbp(gbp), syncedAt);
  const out: Record<string, string> = {};
  for (const s of stores) out[s.store] = s.lamp;
  return out;
}

function nodata(id: string): ItemResult {
  return { id, status: "nodata" };
}

export function evaluate(source: SourceData, screen: ScreenData, now: Date): ItemResult[] {
  const items: ItemResult[] = [];

  if (!source.stores || !screen.stores) {
    items.push(nodata("store.open-count"), nodata("store.area-count"), nodata("store.open-set"));
  } else {
    const expected = openedStores(source.stores, now);
    items.push(compareCount("store.open-count", expected.names.length, screen.stores.names.length));
    items.push(compareSet("store.area-count", expected.areas, screen.stores.areas));
    items.push(compareSet("store.open-set", expected.names, screen.stores.names));
  }

  const syncedMs = screen.syncedAt ? Date.parse(screen.syncedAt) : Number.NaN;
  const synced = Number.isNaN(syncedMs) ? null : new Date(syncedMs);
  const canTasks = Boolean(source.tasks && screen.tasks && synced);
  const lamps = canTasks && synced && source.tasks
    ? expectedTaskLamps(source.tasks, source.gbp ?? [], synced)
    : null;

  for (const id of TASK_ITEM_IDS) {
    if (!lamps || !screen.tasks) {
      items.push(nodata(id));
      continue;
    }
    if (id === "task.gbp" && !source.gbp) {
      items.push(nodata(id));
      continue;
    }
    const expected = lamps[id];
    const actual = screen.tasks[id];
    if (!expected || !actual) items.push(nodata(id));
    else items.push({ id, status: expected === actual ? "match" : "mismatch" });
  }

  if (!source.gbp || !screen.gbp || !synced) {
    items.push(nodata("gbp.store-lamps"));
  } else {
    items.push(compareMap("gbp.store-lamps", expectedGbpLamps(source.gbp, synced), screen.gbp));
  }

  return items;
}
