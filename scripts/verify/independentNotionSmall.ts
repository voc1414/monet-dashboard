/**
 * T5・R12・R13・R14 を、画面の関数を使わずに計算する。
 * 入力は写し（taskLog / storeMaster / recruitSummary の生データ）だけ。
 * run.ts / evaluate.ts からは呼ばない。
 */

const MIN = 60_000;
const JST_MS = 9 * 60 * MIN;
const DONE = new Set(["成功", "公開", "要確認", "対象なし"]);

type ScheduleDef = { name: string; times: string[]; graceMin: number; since: string };

const LOG_DEFS: ScheduleDef[] = [
  { name: "HPBブログ 原稿づくり", times: ["06:00"], graceMin: 60, since: "2026-11-27T06:00:00+09:00" },
  { name: "サロンボード取得", times: ["07:30"], graceMin: 60, since: "2026-11-27T07:30:00+09:00" },
  { name: "L Message集計", times: ["13:30"], graceMin: 60, since: "2026-11-27T13:30:00+09:00" },
  { name: "ブログ公開", times: ["13:30"], graceMin: 60, since: "2026-11-27T13:30:00+09:00" },
  { name: "口コミ返信", times: ["13:30"], graceMin: 60, since: "2026-11-27T13:30:00+09:00" },
  { name: "HPBブログ 予約登録", times: ["20:00"], graceMin: 150, since: "2026-11-26T20:00:00+09:00" },
];

const STAGE_GROUP: Record<string, string> = {
  入社済: "active",
  仮入社: "planned",
  入社前: "ended",
  内定済み契約完了: "ended",
  事前ヒアリング待ち: "selecting",
  事前ヒアリング済み: "selecting",
  見学待ち: "selecting",
  面接予定: "selecting",
  空き待ち: "selecting",
  内定済み未契約: "selecting",
  辞退: "ended",
  お断り: "ended",
  退職: "ended",
  自然辞退: "ended",
};

export type TaskRow = { at: string; task: string; result: string };
export type RecruitCell = { stage: string; count: number };
export type StoreCopy = { name: string; area: string; openedOn: string | null };

export type IndMismatch = { id: string; store: string; month: string; count: number };

function slot(index: number): string {
  return String(index + 1).padStart(2, "0");
}

function atOnDay(dayUtcMidnight: number, hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return dayUtcMidnight + (h * 60 + m) * MIN - JST_MS;
}

function scheduledTimes(def: ScheduleDef, base: Date): number[] {
  const j = new Date(base.getTime() + JST_MS);
  const today = Date.UTC(j.getUTCFullYear(), j.getUTCMonth(), j.getUTCDate());
  const out: number[] = [];
  for (let i = -40; i <= 10; i++) {
    const day = today + i * 1440 * MIN;
    for (const t of def.times) out.push(atOnDay(day, t));
  }
  return out.sort((a, b) => a - b);
}

function calendarDaysLate(missed: number, now: number): number {
  const day = (t: number) => Math.floor((t + 9 * 3600_000) / 86_400_000);
  return day(now) - day(missed);
}

/** 実行記録のランプ。T1〜T4 の状態文言と同じ予定の見方。 */
export function taskLamps(rows: TaskRow[], syncedAt: Date): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [index, def] of LOG_DEFS.entries()) {
    const since = new Date(def.since).getTime();
    const mine = rows.filter((e) => e.task === def.name).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
    const latest = mine[0];
    const lastDone = mine.find((e) => DONE.has(e.result));
    const times = scheduledTimes(def, syncedAt);
    const now = syncedAt.getTime();
    const doneAt = lastDone ? new Date(lastDone.at).getTime() : -Infinity;
    const missed = times.find((x) => x >= since && x + def.graceMin * MIN <= now && x > doneAt + 5 * MIN);
    const pending = times.find((x) => x >= since && x <= now && now < x + def.graceMin * MIN && x > doneAt + 5 * MIN);
    let lamp = "green";
    if (missed !== undefined) {
      const late = calendarDaysLate(missed, now);
      lamp = late >= 3 ? "red" : late >= 2 ? "yellow" : "green";
    } else if (pending !== undefined) {
      lamp = latest ? "green" : "gray";
    } else if (!latest) {
      lamp = "gray";
    }
    out[slot(index)] = lamp;
  }
  return out;
}

/** R12: cells の件数合計。写しの rowCount と完全一致が条件。 */
export function recruitCellTotal(cells: RecruitCell[]): number {
  return cells.reduce((s, c) => s + c.count, 0);
}

/** R13: 採用・在籍の値ごとの件数。空は ""。 */
export function recruitStageCounts(cells: RecruitCell[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const c of cells) {
    const key = c.stage.trim();
    out[key] = (out[key] ?? 0) + c.count;
  }
  return out;
}

/** R14: 指定日までに開店している店の件数。開店日が空の店は入れない。 */
export function openedStoreCount(stores: StoreCopy[], asOfYmd: string): number {
  return stores.filter((s) => {
    const opened = (s.openedOn || "").slice(0, 10);
    return Boolean(s.name && s.area && opened && opened <= asOfYmd);
  }).length;
}

export function jstYmd(iso: string): string {
  const d = new Date(new Date(iso).getTime() + JST_MS);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`;
}

export function jstMonth(iso: string): string {
  return jstYmd(iso).slice(0, 7);
}

export function stageGroupOf(stage: string): string {
  const s = stage.trim();
  if (!s) return "blank";
  return STAGE_GROUP[s] ?? "unknown";
}
