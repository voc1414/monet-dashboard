/**
 * G1〜G5 と T1〜T4 を、画面の関数を使わずに計算する。
 * evaluate の G/T 専用。画面計算への依存を作らない。
 * 規則は items.ts 冒頭の G・T と同じ（完全一致・分まで・空同士は一致）。緩めない。
 */

const MIN = 60_000;
const JST_MS = 9 * 60 * MIN;

type ScheduleDef = {
  name: string;
  times: string[];
  days?: number[];
  graceMin: number;
  since: string;
  source: "log" | "gbp";
};

const GBP_STORES = [
  "春日院", "本通り院", "岡本院", "下伊福院", "姪浜院", "土橋院",
  "楽々園院", "福島院", "高槻院", "堀江院2nd", "堀江院",
];

const GBP_DEF: ScheduleDef = {
  name: "Googleマップ（GBP）",
  times: ["10:00"],
  days: [1, 4],
  graceMin: 60,
  since: "2026-11-30T10:00:00+09:00",
  source: "gbp",
};

const LOG_DEFS: ScheduleDef[] = [
  { name: "HPBブログ 原稿づくり", times: ["06:00"], graceMin: 60, since: "2026-11-27T06:00:00+09:00", source: "log" },
  { name: "サロンボード取得", times: ["07:30"], graceMin: 60, since: "2026-11-27T07:30:00+09:00", source: "log" },
  { name: "L Message集計", times: ["13:30"], graceMin: 60, since: "2026-11-27T13:30:00+09:00", source: "log" },
  { name: "ブログ公開", times: ["13:30"], graceMin: 60, since: "2026-11-27T13:30:00+09:00", source: "log" },
  { name: "口コミ返信", times: ["13:30"], graceMin: 60, since: "2026-11-27T13:30:00+09:00", source: "log" },
  { name: "HPBブログ 予約登録", times: ["20:00"], graceMin: 150, since: "2026-11-26T20:00:00+09:00", source: "log" },
];

const DONE = new Set(["成功", "公開", "要確認", "対象なし"]);

export type IndGbpRow = { at: string; store: string; kind: string; result: string };
export type IndTaskRow = { at: string; task: string; result: string; count: number | null; reason: string };

export type IndGbpView = { posts: string; photos: string; lastPost: string; lastPhoto: string; state: string };
export type IndTaskView = { at: string; state: string; count: string; reason: string; next: string };

export type IndMismatch = { id: string; store: string; month: string };

function slot(index: number): string {
  return String(index + 1).padStart(2, "0");
}

function atOnDay(dayUtcMidnight: number, hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return dayUtcMidnight + (h * 60 + m) * MIN - JST_MS;
}

function scheduledTimes(def: ScheduleDef, base: Date, back: number, ahead: number): number[] {
  const j = new Date(base.getTime() + JST_MS);
  const today = Date.UTC(j.getUTCFullYear(), j.getUTCMonth(), j.getUTCDate());
  const out: number[] = [];
  for (let i = -back; i <= ahead; i++) {
    const day = today + i * 1440 * MIN;
    const wd = new Date(day).getUTCDay();
    if (def.days && !def.days.includes(wd)) continue;
    for (const t of def.times) out.push(atOnDay(day, t));
  }
  return out.sort((a, b) => a - b);
}

function calendarDaysLate(missed: number, now: number): number {
  const day = (t: number) => Math.floor((t + 9 * 3600_000) / 86_400_000);
  return day(now) - day(missed);
}

function formatJst(iso?: string): string {
  if (!iso) return "—";
  const d = new Date(new Date(iso).getTime() + JST_MS);
  const w = "日月火水木金土"[d.getUTCDay()];
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${w}) ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

function minuteKey(iso: string): string {
  if (!iso) return "";
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "";
  const d = new Date(t + JST_MS);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

function textKey(value: string): string {
  return value.normalize("NFC").trim();
}

export function jstMonth(syncedAt: Date): string {
  const d = new Date(syncedAt.getTime() + JST_MS);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}`;
}

export function rowsAtOrBefore<T extends { at: string }>(rows: T[], syncedAt: Date): T[] {
  const cutoff = syncedAt.getTime();
  return rows.filter((row) => {
    const t = Date.parse(row.at);
    return !Number.isNaN(t) && t <= cutoff;
  });
}

type StoreCalc = { posts: number; photos: number; lastPost?: string; lastPhoto?: string; label: string };

function summarizeStore(store: string, entries: IndGbpRow[], now: Date): StoreCalc {
  const times = scheduledTimes(GBP_DEF, now, 40, 0);
  const since = new Date(GBP_DEF.since).getTime();
  const t = now.getTime();
  // Notion・写しの列挙順が異なっても、同時刻の失敗の方を「直近」とする。
  const resultPriorities = ["エラー", "停止", "", "公開"];
  const priorityOf = (value: string) => {
    const index = resultPriorities.indexOf(value);
    return index < 0 ? 2 : index;
  };
  const mine = entries.filter((e) => e.store === store).sort((a, b) => {
    const order = Date.parse(b.at) - Date.parse(a.at) || priorityOf(a.result) - priorityOf(b.result);
    if (order) return order;
    const keyA = [a.kind, a.result].join("\u0000"), keyB = [b.kind, b.result].join("\u0000");
    return keyA < keyB ? -1 : keyA > keyB ? 1 : 0;
  });
  const auto = mine.filter((e) => new Date(e.at).getTime() >= since);
  const ok = auto.filter((e) => e.result === "公開");
  const lastPost = ok.find((e) => e.kind === "投稿")?.at;
  const lastPhoto = ok.find((e) => e.kind === "写真")?.at;
  const latest = auto[0];
  const problem = latest && latest.result !== "公開" ? latest : undefined;
  const missedOf = (last?: string) => {
    const doneAt = last ? new Date(last).getTime() : -Infinity;
    return times.find((x) => x >= since && x + GBP_DEF.graceMin * MIN <= t && x > doneAt + 5 * MIN);
  };
  const misses = [
    { kind: "投稿", at: missedOf(lastPost) },
    { kind: "写真", at: missedOf(lastPhoto) },
  ].filter((m) => m.at !== undefined) as { kind: string; at: number }[];
  const tests = mine.length - auto.length;
  const posts = ok.filter((e) => e.kind === "投稿").length;
  const photos = ok.filter((e) => e.kind === "写真").length;
  if (!misses.length) {
    if (!ok.length) {
      const note = tests ? `（開始前のテスト ${tests}件）` : "";
      return { posts, photos, lastPost, lastPhoto, label: `自動公開は ${formatJst(GBP_DEF.since)} から${note}` };
    }
    return {
      posts,
      photos,
      lastPost,
      lastPhoto,
      label: problem ? `直近が${problem.result}（${problem.kind}）` : "予定どおり",
    };
  }
  const parts = misses.map((m) => {
    const d = calendarDaysLate(m.at, t);
    const when = formatJst(new Date(m.at).toISOString());
    return d >= 1 ? `${m.kind}が${d}日遅れ（${when} から）` : `${m.kind}が未公開（${when} の分）`;
  });
  return { posts, photos, lastPost, lastPhoto, label: parts.join("・") };
}

function summarizeLog(def: ScheduleDef, log: IndTaskRow[], syncedAt: Date): { at: string; state: string; count: string; reason: string; next: string } {
  const since = new Date(def.since).getTime();
  const mine = log.filter((e) => e.task === def.name).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const latest = mine[0];
  const lastDone = mine.find((e) => DONE.has(e.result));
  const times = scheduledTimes(def, syncedAt, 40, 10);
  const now = syncedAt.getTime();
  const nextMs = times.find((x) => x > now);
  const doneAt = lastDone ? new Date(lastDone.at).getTime() : -Infinity;
  const missed = times.find((x) => x >= since && x + def.graceMin * MIN <= now && x > doneAt + 5 * MIN);
  const pending = times.find((x) => x >= since && x <= now && now < x + def.graceMin * MIN && x > doneAt + 5 * MIN);
  const next = nextMs !== undefined ? new Date(nextMs).toISOString() : "";
  const expected = missed !== undefined ? new Date(missed).toISOString() : "";
  const waiting = pending !== undefined ? new Date(pending).toISOString() : "";

  let label: string;
  if (missed !== undefined) {
    const lateDays = calendarDaysLate(missed, now);
    const failed = latest && new Date(latest.at).getTime() >= missed - 5 * MIN && !DONE.has(latest.result) ? latest.result : undefined;
    label = lateDays >= 1
      ? `${lateDays}日遅れ${failed ? `・直近は${failed}` : ""}（${formatJst(expected)} から）`
      : `${failed ?? "遅れ・記録なし"}（${formatJst(expected)} の分）`;
  } else if (pending !== undefined) {
    if (latest && new Date(latest.at).getTime() > doneAt && !DONE.has(latest.result)) {
      const when = new Date(latest.at).getTime() >= pending - 5 * MIN ? `${formatJst(waiting)} の分` : `${formatJst(latest.at)} の実行`;
      label = `${latest.result}（${when}）`;
    } else {
      const prev = latest?.result === "要確認" ? "（前回は要確認）" : "";
      label = `${formatJst(waiting)} の分を待っています${prev}`;
    }
  } else if (!latest) {
    label = `記録は ${formatJst(def.since)} から`;
  } else {
    label = latest.result;
  }

  const count = latest?.count != null && label === latest.result && latest.result === "成功" ? String(latest.count) : "";
  const reason = latest?.reason && latest.result !== "成功" ? latest.reason : "";
  return { at: latest?.at ?? "", state: label, count, reason, next };
}

export function independentGbpViews(rows: IndGbpRow[], syncedAt: Date): Record<string, IndGbpView> {
  const out: Record<string, IndGbpView> = {};
  GBP_STORES.forEach((store, index) => {
    const row = summarizeStore(store, rows, syncedAt);
    out[slot(index)] = {
      posts: String(row.posts),
      photos: String(row.photos),
      lastPost: row.lastPost ?? "",
      lastPhoto: row.lastPhoto ?? "",
      state: row.label,
    };
  });
  return out;
}

export function independentTaskViews(rows: IndTaskRow[], syncedAt: Date): Record<string, IndTaskView> {
  const out: Record<string, IndTaskView> = {};
  LOG_DEFS.forEach((def, index) => {
    out[slot(index)] = summarizeLog(def, rows, syncedAt);
  });
  return out;
}

function storeOfSlot(n: string): string {
  const index = Number(n) - 1;
  return GBP_STORES[index] ?? "";
}

/** 画面側と独立計算の差を比較する。公開結果への射影は呼び出し元の責務。 */
export function dryRunMismatches(
  currentGbp: Record<string, IndGbpView> | null,
  currentTasks: Record<string, IndTaskView> | null,
  nextGbp: Record<string, IndGbpView>,
  nextTasks: Record<string, IndTaskView>,
  syncedAt: Date,
): IndMismatch[] {
  const month = jstMonth(syncedAt);
  const out: IndMismatch[] = [];
  const push = (id: string, store: string) => out.push({ id, store, month });
  for (const [index] of GBP_STORES.entries()) {
    const n = slot(index);
    const seen = currentGbp?.[n];
    const row = nextGbp[n];
    if (!seen || !row) {
      push(`G1.${n}`, storeOfSlot(n));
      push(`G2.${n}`, storeOfSlot(n));
      push(`G3.${n}`, storeOfSlot(n));
      push(`G4.${n}`, storeOfSlot(n));
      push(`G5.${n}`, storeOfSlot(n));
      continue;
    }
    if (row.posts !== seen.posts) push(`G1.${n}`, storeOfSlot(n));
    if (row.photos !== seen.photos) push(`G2.${n}`, storeOfSlot(n));
    if (minuteKey(row.lastPost) !== minuteKey(seen.lastPost)) push(`G3.${n}`, storeOfSlot(n));
    if (minuteKey(row.lastPhoto) !== minuteKey(seen.lastPhoto)) push(`G4.${n}`, storeOfSlot(n));
    if (textKey(row.state) !== textKey(seen.state)) push(`G5.${n}`, storeOfSlot(n));
  }
  for (const [index] of LOG_DEFS.entries()) {
    const n = slot(index);
    const seen = currentTasks?.[n];
    const row = nextTasks[n];
    if (!seen || !row) {
      push(`T1.${n}`, "");
      push(`T2.${n}`, "");
      push(`T3.${n}`, "");
      push(`T4.${n}`, "");
      continue;
    }
    if (minuteKey(row.at) !== minuteKey(seen.at)) push(`T1.${n}`, "");
    if (textKey(row.state) !== textKey(seen.state)) push(`T2.${n}`, "");
    if (row.count !== seen.count || textKey(row.reason) !== textKey(seen.reason)) push(`T3.${n}`, "");
    if (minuteKey(row.next) !== minuteKey(seen.next)) push(`T4.${n}`, "");
  }
  return out;
}

export function dryRunCounts(mismatches: IndMismatch[]): Record<string, { checked: number; mismatch: number }> {
  const groups = ["G1", "G2", "G3", "G4", "G5", "T1", "T2", "T3", "T4"];
  const checked = { G1: GBP_STORES.length, G2: GBP_STORES.length, G3: GBP_STORES.length, G4: GBP_STORES.length, G5: GBP_STORES.length, T1: LOG_DEFS.length, T2: LOG_DEFS.length, T3: LOG_DEFS.length, T4: LOG_DEFS.length };
  const out: Record<string, { checked: number; mismatch: number }> = {};
  for (const group of groups) {
    out[group] = { checked: checked[group as keyof typeof checked], mismatch: mismatches.filter((m) => m.id.startsWith(`${group}.`)).length };
  }
  return out;
}
