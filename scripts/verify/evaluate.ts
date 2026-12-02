/**
 * 元データから、画面に出る値を別経路で計算して突き合わせる。
 * 自動タスクと Googleマップは、画面が使っている「写しを作った時刻」で計算する。
 * 店舗数は、画面を見ている人の日本時間で「先月の末日までに開店」した件数。
 * 一致の幅は items.ts 冒頭の1行ずつ。
 */

import { summarize, type GbpEntry } from "@/lib/gbpSummary";
import { summarizeTasks, type TaskLogEntry, type TaskStatus } from "@/lib/taskSummary";
import ratesJson from "../../client/src/data/recruitHeadcount.json";
import { evaluateRecruit, type RecruitScreen, type RecruitSource } from "./recruit";
import { evaluateNps, type NpsScreen, type NpsSource } from "./nps";
import { evaluateRecruitDetail, type RecruitDetailScreen } from "./recruitDetail";
import { evaluateIdealSaved, type IdealSaveRow } from "./idealSync";
import { GBP_SLOTS, LOG_TASKS, SNAPSHOT_LAG_MS, SYNC_GBP_SNAPSHOT, SYNC_TASK_SNAPSHOT, TASK_SLOTS, VERIFY_ROW_IDS, groupOf } from "./items";

export type StoreRow = { name: string; area: string; openedOn: string | null; seats?: number | null; idealStaff?: number | null; idealPart?: number | null; editedAt?: string | null };
export type TaskRow = { at: string; task: string; result: string; count: number | null; reason: string };
export type GbpRow = { at: string; store: string; kind: string; result: string };

export type ItemStatus = "match" | "mismatch" | "nodata";
export type ItemResult = { id: string; status: ItemStatus };

export type GbpFields = { posts: string; photos: string; lastPost: string; lastPhoto: string; state: string };
export type TaskFields = { at: string; state: string; count: string; reason: string; next: string };

export type SourceData = {
  stores: StoreRow[] | null;
  tasks: TaskRow[] | null;
  gbp: GbpRow[] | null;
  recruit?: RecruitSource | null;
  nps?: NpsSource | null;
  idealLog?: IdealSaveRow[] | null;
};

export type ScreenData = {
  storeCount: number | null;
  syncedAt: string | null;
  gbp: Record<string, GbpFields> | null;
  tasks: Record<string, TaskFields> | null;
  recruit?: RecruitScreen | null;
  nps?: NpsScreen | null;
  recruitDetail?: RecruitDetailScreen | null;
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

/** 日本時間の「YYYY-MM-DD HH:MM」。秒は落とす。空は空。 */
export function minuteKey(iso: string): string {
  if (!iso) return "";
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "";
  const d = new Date(t + 9 * 60 * 60 * 1000);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

function textKey(value: string): string {
  return value.normalize("NFC").trim();
}

function asTask(rows: TaskRow[]): TaskLogEntry[] {
  return rows.map((r) => ({ at: r.at, task: r.task, result: r.result, count: r.count, reason: r.reason }));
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

/** 画面が件数を出しているときだけ、その整数。出ていなければ空。 */
export function shownCount(s: TaskStatus): string {
  if (s.latest?.count != null && s.label === s.latest.result && s.latest.result === "成功") return String(s.latest.count);
  return "";
}

/** 画面が理由を出しているときだけ、その文言。成功の行は出さない。 */
export function shownReason(s: TaskStatus): string {
  if (s.latest?.reason && s.latest.result !== "成功") return s.latest.reason;
  return "";
}

export function expectedGbpFields(gbp: GbpRow[], syncedAt: Date): Record<string, GbpFields> {
  const rows = summarize(asGbp(gbp), syncedAt);
  const out: Record<string, GbpFields> = {};
  GBP_SLOTS.forEach((n, index) => {
    const row = rows[index];
    if (!row) return;
    out[n] = {
      posts: String(row.posts),
      photos: String(row.photos),
      lastPost: row.lastPost ?? "",
      lastPhoto: row.lastPhoto ?? "",
      state: row.label,
    };
  });
  return out;
}

export function expectedTaskFields(tasks: TaskRow[], syncedAt: Date): Record<string, TaskFields> {
  const rows = summarizeTasks(asTask(tasks), [], syncedAt);
  const byName = new Map(rows.map((row) => [row.def.name, row]));
  const out: Record<string, TaskFields> = {};
  LOG_TASKS.forEach((task, index) => {
    const row = byName.get(task.name);
    if (!row) return;
    out[TASK_SLOTS[index]] = {
      at: row.latest?.at ?? "",
      state: row.label,
      count: shownCount(row),
      reason: shownReason(row),
      next: row.next ?? "",
    };
  });
  return out;
}

function nodata(id: string): ItemResult {
  return { id, status: "nodata" };
}

/** 画面の写しの時刻以前の行だけ。それより新しい行は、その時点の画面には無い。 */
export function rowsAtOrBefore<T extends { at: string }>(rows: T[], syncedAt: Date): T[] {
  const cutoff = syncedAt.getTime();
  return rows.filter((row) => {
    const t = Date.parse(row.at);
    return !Number.isNaN(t) && t <= cutoff;
  });
}

/** 写しより新しい行の最も新しい時刻が、写しより90分を超えていれば不一致。無ければ一致。 */
export function snapshotItem(id: string, rows: { at: string }[] | null, syncedAt: Date | null): ItemResult {
  if (!rows || !syncedAt) return nodata(id);
  const cutoff = syncedAt.getTime();
  let newestAfter = -Infinity;
  for (const row of rows) {
    const t = Date.parse(row.at);
    if (!Number.isNaN(t) && t > cutoff && t > newestAfter) newestAfter = t;
  }
  if (newestAfter === -Infinity) return { id, status: "match" };
  return { id, status: newestAfter - cutoff > SNAPSHOT_LAG_MS ? "mismatch" : "match" };
}

function byMinute(id: string, expected: string, actual: string | undefined): ItemResult {
  if (actual === undefined) return nodata(id);
  return { id, status: minuteKey(expected) === minuteKey(actual) ? "match" : "mismatch" };
}

function byText(id: string, expected: string, actual: string | undefined): ItemResult {
  if (actual === undefined) return nodata(id);
  return { id, status: textKey(expected) === textKey(actual) ? "match" : "mismatch" };
}

export function evaluate(source: SourceData, screen: ScreenData, now: Date): ItemResult[] {
  const items: ItemResult[] = [];

  if (!source.stores || screen.storeCount === null) items.push(nodata("H1"));
  else items.push({ id: "H1", status: openedStores(source.stores, now).names.length === screen.storeCount ? "match" : "mismatch" });

  const syncedMs = screen.syncedAt ? Date.parse(screen.syncedAt) : Number.NaN;
  const synced = Number.isNaN(syncedMs) ? null : new Date(syncedMs);
  const gbpAsOf = source.gbp && synced ? rowsAtOrBefore(source.gbp, synced) : null;
  const gbpRows = gbpAsOf && synced ? summarize(asGbp(gbpAsOf), synced) : null;
  for (const [index, n] of GBP_SLOTS.entries()) {
    const row = gbpRows?.[index];
    const seen = screen.gbp?.[n];
    if (!row || !seen) {
      items.push(nodata(`G1.${n}`), nodata(`G2.${n}`), nodata(`G3.${n}`), nodata(`G4.${n}`), nodata(`G5.${n}`));
      continue;
    }
    items.push({ id: `G1.${n}`, status: String(row.posts) === seen.posts ? "match" : "mismatch" });
    items.push({ id: `G2.${n}`, status: String(row.photos) === seen.photos ? "match" : "mismatch" });
    items.push(byMinute(`G3.${n}`, row.lastPost ?? "", seen.lastPost));
    items.push(byMinute(`G4.${n}`, row.lastPhoto ?? "", seen.lastPhoto));
    items.push(byText(`G5.${n}`, row.label, seen.state));
  }

  const tasksAsOf = source.tasks && synced ? rowsAtOrBefore(source.tasks, synced) : null;
  const taskRows = tasksAsOf && synced ? summarizeTasks(asTask(tasksAsOf), [], synced) : null;
  const byName = new Map(taskRows?.map((s) => [s.def.name, s]));
  for (const [index, task] of LOG_TASKS.entries()) {
    const n = TASK_SLOTS[index];
    const row = byName.get(task.name);
    const seen = screen.tasks?.[n];
    if (!row || !seen) {
      items.push(nodata(`T1.${n}`), nodata(`T2.${n}`), nodata(`T3.${n}`), nodata(`T4.${n}`));
      continue;
    }
    items.push(byMinute(`T1.${n}`, row.latest?.at ?? "", seen.at));
    items.push(byText(`T2.${n}`, row.label, seen.state));
    const countOk = shownCount(row) === seen.count;
    const reasonOk = textKey(shownReason(row)) === textKey(seen.reason);
    items.push({ id: `T3.${n}`, status: countOk && reasonOk ? "match" : "mismatch" });
    items.push(byMinute(`T4.${n}`, row.next ?? "", seen.next));
  }

  items.push(snapshotItem(SYNC_TASK_SNAPSHOT, source.tasks, synced));
  items.push(snapshotItem(SYNC_GBP_SNAPSHOT, source.gbp, synced));
  items.push(...evaluateRecruit(
    source.recruit ?? null,
    screen.recruit ?? null,
    source.stores?.map((s) => ({ name: s.name, seats: s.seats ?? null, idealStaff: s.idealStaff ?? null, idealPart: s.idealPart ?? null })) ?? null,
    { 社員: ratesJson.perSeat.社員, パート: ratesJson.perSeat.パート },
  ));

  items.push(...evaluateRecruitDetail(source.recruit ?? null, screen.recruitDetail ?? null).items);
  items.push(...evaluateNps(source.nps ?? null, screen.nps ?? null).items);
  items.push(evaluateIdealSaved(
    source.idealLog === undefined ? null : source.idealLog,
    source.stores
      ? source.stores.map((s) => ({
          name: s.name,
          seats: s.seats ?? null,
          idealStaff: s.idealStaff ?? null,
          idealPart: s.idealPart ?? null,
          editedAt: s.editedAt ?? null,
        }))
      : null,
  ));

  if (items.length !== VERIFY_ROW_IDS.length) {
    const have = new Set(items.map((item) => item.id));
    for (const id of VERIFY_ROW_IDS) if (!have.has(id)) items.push(nodata(id));
  }
  const order = new Map(VERIFY_ROW_IDS.map((id, index) => [id, index]));
  return items.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
}

export type GroupCoverage = "full" | "partial" | "none";

/** 項目IDごと。全行を比べられたら full、一部だけなら partial、1行も読めなければ none。 */
export function groupCoverage(items: ItemResult[]): Record<string, GroupCoverage> {
  const grouped = new Map<string, ItemStatus[]>();
  for (const item of items) {
    const group = groupOf(item.id);
    grouped.set(group, [...(grouped.get(group) ?? []), item.status]);
  }
  const out: Record<string, GroupCoverage> = {};
  for (const [group, statuses] of grouped) {
    const unread = statuses.filter((status) => status === "nodata").length;
    if (unread === statuses.length) out[group] = "none";
    else if (unread === 0) out[group] = "full";
    else out[group] = "partial";
  }
  return out;
}
