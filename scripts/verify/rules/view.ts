/**
 * 店舗数以外の、自動タスクと Googleマップの画面値。
 * client/src の計算は import しない。予定の時刻と猶予は、画面と同じ決まりをここに写す。
 * 公開する結果には、このファイルの名前や文言を出さない。
 */

const MIN = 60_000;
const JST = 9 * 60 * MIN;
const DAY = 1440 * MIN;
const DONE = new Set(["成功", "公開", "要確認", "対象なし"]);

export type Lamp = "green" | "yellow" | "red" | "gray";

type Schedule = {
  name: string;
  times: string[];
  days?: number[];
  graceMin: number;
  since: string;
};

export const GBP_STORES = [
  "春日院", "本通院", "岡本院", "下伊福院", "姪浜院", "土橋院",
  "楽々園院", "福島院", "高槻院", "堀江院2nd", "堀江院",
];

const GBP_SCHEDULE: Schedule = {
  name: "Googleマップ（GBP）",
  times: ["10:00"],
  days: [1, 4],
  graceMin: 60,
  since: "2026-11-30T10:00:00+09:00",
};

export const LOG_TASK_DEFS: Schedule[] = [
  { name: "HPBブログ 原稿づくり", times: ["06:00"], graceMin: 60, since: "2026-11-27T06:00:00+09:00" },
  { name: "サロンボード取得", times: ["07:30"], graceMin: 60, since: "2026-11-27T07:30:00+09:00" },
  { name: "L Message集計", times: ["13:30"], graceMin: 60, since: "2026-11-27T13:30:00+09:00" },
  { name: "ブログ公開", times: ["13:30"], graceMin: 60, since: "2026-11-27T13:30:00+09:00" },
  { name: "口コミ返信", times: ["13:30"], graceMin: 60, since: "2026-11-27T13:30:00+09:00" },
  { name: "HPBブログ 予約登録", times: ["20:00"], graceMin: 150, since: "2026-11-26T20:00:00+09:00" },
];

export type GbpInput = { at: string; store: string; kind: string; result: string };
export type LogInput = { at: string; task: string; result: string; count: number | null; reason: string };

export type GbpView = {
  posts: number;
  photos: number;
  lastPost?: string;
  lastPhoto?: string;
  label: string;
};

export type LogView = {
  name: string;
  label: string;
  latest?: LogInput;
  next?: string;
};

function atOnDay(dayUtcMidnight: number, hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return dayUtcMidnight + (h * 60 + m) * MIN - JST;
}

function scheduledTimes(def: Schedule, base: Date, back: number, ahead: number): number[] {
  const j = new Date(base.getTime() + JST);
  const today = Date.UTC(j.getUTCFullYear(), j.getUTCMonth(), j.getUTCDate());
  const out: number[] = [];
  for (let i = -back; i <= ahead; i++) {
    const day = today + i * DAY;
    const wd = new Date(day).getUTCDay();
    if (def.days && !def.days.includes(wd)) continue;
    for (const t of def.times) out.push(atOnDay(day, t));
  }
  return out.sort((a, b) => a - b);
}

function calendarDaysLate(missed: number, now: number): number {
  const day = (t: number) => Math.floor((t + JST) / 86_400_000);
  return day(now) - day(missed);
}

function formatJst(iso?: string): string {
  if (!iso) return "—";
  const d = new Date(new Date(iso).getTime() + JST);
  const w = "日月火水木金土"[d.getUTCDay()];
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${w}) ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

export function summarizeGbp(entries: GbpInput[], now: Date, stores: string[] = GBP_STORES): GbpView[] {
  const def = GBP_SCHEDULE;
  const times = scheduledTimes(def, now, 40, 0);
  const since = new Date(def.since).getTime();
  const t = now.getTime();
  return stores.map((store) => {
    const mine = entries.filter((e) => e.store === store).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
    const auto = mine.filter((e) => new Date(e.at).getTime() >= since);
    const ok = auto.filter((e) => e.result === "公開");
    const lastPost = ok.find((e) => e.kind === "投稿")?.at;
    const lastPhoto = ok.find((e) => e.kind === "写真")?.at;
    const latest = auto[0];
    const problem = latest && latest.result !== "公開" ? latest : undefined;
    const missedOf = (last?: string) => {
      const doneAt = last ? new Date(last).getTime() : -Infinity;
      return times.find((x) => x >= since && x + def.graceMin * MIN <= t && x > doneAt + 5 * MIN);
    };
    const misses = [
      { kind: "投稿", at: missedOf(lastPost) },
      { kind: "写真", at: missedOf(lastPhoto) },
    ].filter((m) => m.at !== undefined) as { kind: string; at: number }[];
    const posts = ok.filter((e) => e.kind === "投稿").length;
    const photos = ok.filter((e) => e.kind === "写真").length;
    const tests = mine.length - auto.length;
    if (!misses.length) {
      if (!ok.length) {
        const note = tests ? `（開始前のテスト ${tests}件）` : "";
        return { posts, photos, lastPost, lastPhoto, label: `自動公開は ${formatJst(def.since)} から${note}` };
      }
      return { posts, photos, lastPost, lastPhoto, label: problem ? `直近が${problem.result}（${problem.kind}）` : "予定どおり" };
    }
    const parts = misses.map((m) => {
      const d = calendarDaysLate(m.at, t);
      const when = formatJst(new Date(m.at).toISOString());
      return d >= 1 ? `${m.kind}が${d}日遅れ（${when} から）` : `${m.kind}が未公開（${when} の分）`;
    });
    return { posts, photos, lastPost, lastPhoto, label: parts.join("・") };
  });
}

export function summarizeLog(log: LogInput[], syncedAt: Date): LogView[] {
  return LOG_TASK_DEFS.map((def) => {
    const since = new Date(def.since).getTime();
    const mine = log.filter((e) => e.task === def.name).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
    const latest = mine[0];
    const lastDone = mine.find((e) => DONE.has(e.result));
    const times = scheduledTimes(def, syncedAt, 40, 10);
    const now = syncedAt.getTime();
    const next = times.find((t) => t > now);
    const doneAt = lastDone ? new Date(lastDone.at).getTime() : -Infinity;
    const missed = times.find((t) => t >= since && t + def.graceMin * MIN <= now && t > doneAt + 5 * MIN);
    const pending = times.find((t) => t >= since && t <= now && now < t + def.graceMin * MIN && t > doneAt + 5 * MIN);
    const nextIso = next !== undefined ? new Date(next).toISOString() : undefined;
    if (missed !== undefined) {
      const lateDays = calendarDaysLate(missed, now);
      const failed = latest && new Date(latest.at).getTime() >= missed - 5 * MIN && !DONE.has(latest.result) ? latest.result : undefined;
      const expected = new Date(missed).toISOString();
      const label =
        lateDays >= 1
          ? `${lateDays}日遅れ${failed ? `・直近は${failed}` : ""}（${formatJst(expected)} から）`
          : `${failed ?? "遅れ・記録なし"}（${formatJst(expected)} の分）`;
      return { name: def.name, label, latest, next: nextIso };
    }
    if (pending !== undefined) {
      const waiting = new Date(pending).toISOString();
      if (latest && new Date(latest.at).getTime() > doneAt && !DONE.has(latest.result)) {
        const when = new Date(latest.at).getTime() >= pending - 5 * MIN ? `${formatJst(waiting)} の分` : `${formatJst(latest.at)} の実行`;
        return { name: def.name, label: `${latest.result}（${when}）`, latest, next: nextIso };
      }
      const prev = latest?.result === "要確認" ? "（前回は要確認）" : "";
      return { name: def.name, label: `${formatJst(waiting)} の分を待っています${prev}`, latest, next: nextIso };
    }
    if (!latest) return { name: def.name, label: `記録は ${formatJst(def.since)} から`, latest, next: nextIso };
    return { name: def.name, label: latest.result, latest, next: nextIso };
  });
}

export function shownCount(row: LogView): string {
  if (row.latest?.count != null && row.label === row.latest.result && row.latest.result === "成功") return String(row.latest.count);
  return "";
}

export function shownReason(row: LogView): string {
  if (row.latest?.reason && row.latest.result !== "成功") return row.latest.reason;
  return "";
}

/** taskLog.ts の取り込み時刻。モジュールは import せず、ファイルのその1行だけを読む。 */
export function copyAtFromText(text: string): string | null {
  const found = text.match(/TASK_LOG_SYNCED_AT = "([^"]+)"/);
  return found?.[1] ?? null;
}
