/**
 * 店舗別売上が「何日分まで」の数字かを決める（2026-12-25 林さん「2つとも作って」）。
 *
 * 店舗カードの売上（store_official）には「いつまでの数字か」の列が無い。
 * 毎朝の取得で月別の集計だけが失敗すると、日ごとの表（daily_new）は前日まで進むのに
 * 売上は前の日のまま残る（2026-12-25 の朝に起きた）。
 * だから daily_new の最新日をそのまま売上の日付として出してはいけない。
 *
 * 決め方：同じ朝に別々に取った2つの月合計を比べる。
 *   store_official … サロンボードの「月別売上集計」の純売上（画面に出している数字）
 *   sales_summary  … 売上明細を足した純売上（daily_new と同じ明細から作る）
 * 1円まで同じなら、画面の数字は明細と同じ日まで入っている → 日付は明細の最新日。
 * 画面の数字のほうが小さければ、明細の最新日まで入っていない可能性がある。
 * それ以外は確かめられないので、日付を出さない。
 *
 * 終わった月は比べない。店の行は毎回13か月ぶんまとめて入れ替わるので、翌月の行があれば
 * 翌月に入ってから取り直した数字＝月末まで入っている。
 *
 * 日付を間違えうる場合：
 *  - 夜のうちに見ると、前の日の途中で手動で取り直した数字かどうかは分からない
 *    （取り直した当日に見たときは「途中まで」と出す）
 *  - 2つの集計が恒常的にずれている月は、当月のあいだ「可能性」の注意が出続ける
 *    （2026年の実績では岡本院 9・10月、高槻院 5・6月。会計の月の付け方の差とみられる）
 */

export interface OfficialMonth {
  storeName: string;
  /** YYYY-MM */
  yearMonth: string;
  totalSales: number;
}

export interface DetailMonth {
  storeName: string;
  yearMonth: string;
  /** 読めない値は null */
  netSales: number | null;
  customers: number | null;
}

export interface DetailDay {
  store: string;
  /** YYYY-MM-DD */
  date: string;
  customers: number;
}

export type SalesAsOf =
  /** date 分まで入っている。partial は当日の途中、late は昨日分がまだ */
  | { status: "confirmed"; date: string; partial: boolean; missingFrom: string | null; missingTo: string | null }
  /** date 分が入っていない可能性がある（それより前も欠けているかもしれない） */
  | { status: "behind"; date: string }
  /** 月が始まったばかりで売上がまだ無い */
  | { status: "empty"; month: string }
  | { status: "unknown" };

export interface SalesDetail {
  /** 明細の最新日（全店） */
  latest: string;
  /** `${店舗}|${年月}` → 純売上。読めない・2行ある月は null */
  sales: Map<string, number | null>;
}

/** 毎朝7:30の取得が終わっているはずの時刻（日本時間）。これより前は昨日分が無くても普通 */
const FETCH_DONE_HHMM = "08:30";

const isYmd = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
const key = (store: string, month: string) => `${store}|${month}`;

export function addDays(ymd: string, n: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

export function monthEnd(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

/** 日本時間の日付と時刻 */
export function jstNow(now: Date): { today: string; hhmm: string } {
  const iso = new Date(now.getTime() + 9 * 3600_000).toISOString();
  return { today: iso.slice(0, 10), hhmm: iso.slice(11, 16) };
}

/**
 * 明細から作った2つの表をまとめる。日付の根拠に使えないときは null。
 * シートは daily_new → sales_summary の順に別々に書き込まれるので、途中で止まると
 * daily_new だけ新しくなる。月の客数は、日ごとの客数の合計より小さくならない
 * （同じ日の同じ客を1人と数えるのは日ごとの側）。小さい店があれば書き込みの途中とみなす。
 */
export function buildSalesDetail(months: DetailMonth[], days: DetailDay[], today: string): SalesDetail | null {
  let latest = "";
  for (const d of days) if (isYmd(d.date) && d.date > latest) latest = d.date;
  if (!latest || latest > today || months.length === 0) return null;

  const sales = new Map<string, number | null>();
  const customers = new Map<string, number | null>();
  for (const m of months) {
    const k = key(m.storeName, m.yearMonth);
    sales.set(k, sales.has(k) ? null : m.netSales);
    customers.set(k, customers.has(k) ? null : m.customers);
  }

  const latestMonth = latest.slice(0, 7);
  const daily = new Map<string, number>();
  for (const d of days) {
    if (d.date.slice(0, 7) === latestMonth) daily.set(d.store, (daily.get(d.store) ?? 0) + d.customers);
  }
  for (const [store, sum] of Array.from(daily)) {
    const total = customers.get(key(store, latestMonth));
    if (total == null || total < sum) return null;
  }
  return { latest, sales };
}

/**
 * 1院ぶん。months は選んだ期間の月（全期間は undefined）。期間の中で最後の月の日付を返す。
 * その期間にサロンボードの数字が無い院は null（何も出さない）。
 */
export function salesAsOf(args: {
  store: string;
  months?: string[];
  official: OfficialMonth[];
  detail: SalesDetail | null;
  now: Date;
}): SalesAsOf | null {
  const { store, months, official, detail, now } = args;
  const own = official.filter((r) => r.storeName === store);
  const picked = own.filter((r) => !months || months.includes(r.yearMonth));
  if (picked.length === 0) return null;
  const row = picked.reduce((a, b) => (b.yearMonth > a.yearMonth ? b : a));
  const month = row.yearMonth;

  const complete = (date: string): SalesAsOf => ({ status: "confirmed", date, partial: false, missingFrom: null, missingTo: null });
  if (own.some((r) => r.yearMonth > month)) return complete(monthEnd(month));
  if (!detail) return { status: "unknown" };

  const detailMonth = detail.latest.slice(0, 7);
  // 月が替わって、まだ会計が1件も無い
  if (detailMonth < month) return row.totalSales === 0 ? { status: "empty", month } : { status: "unknown" };

  const k = key(store, month);
  // 月に会計が無い院は明細の集計に行ができない＝0円。読めない値（null）とは分ける
  const detailSales = detail.sales.has(k) ? (detail.sales.get(k) ?? null) : 0;
  if (detailSales === null) return { status: "unknown" };
  const date = detailMonth === month ? detail.latest : monthEnd(month);
  if (row.totalSales < detailSales) return { status: "behind", date };
  if (row.totalSales > detailSales) return { status: "unknown" };
  if (detailMonth > month) return complete(date);

  const { today, hhmm } = jstNow(now);
  if (date === today) return { status: "confirmed", date, partial: true, missingFrom: null, missingTo: null };
  // 朝の取得が終わる前は、おとといまでで普通
  const due = addDays(today, hhmm < FETCH_DONE_HHMM ? -2 : -1);
  const missingTo = due < monthEnd(month) ? due : monthEnd(month);
  return date < missingTo
    ? { status: "confirmed", date, partial: false, missingFrom: addDays(date, 1), missingTo }
    : complete(date);
}

const md = (ymd: string) => `${Number(ymd.slice(5, 7))}/${Number(ymd.slice(8, 10))}`;

/** 画面の1行。parts は途中で折り返さないかたまり */
export interface AsOfLine {
  parts: string[];
  warn: boolean;
}

/** 院ごとの1行 */
export function asOfLine(a: SalesAsOf): AsOfLine {
  switch (a.status) {
    case "confirmed":
      if (a.partial) return { parts: ["売上・客数は", `${md(a.date)}の途中まで`], warn: false };
      return { parts: ["売上・客数は", `${md(a.date)}分まで`], warn: a.missingFrom !== null };
    case "behind":
      return { parts: ["売上・客数に", `${md(a.date)}分が`, "入っていない可能性"], warn: true };
    case "empty":
      return { parts: [`${Number(a.month.slice(5))}月の売上は`, "まだありません"], warn: false };
    case "unknown":
      return { parts: ["売上・客数が", "何日分までか", "確認できません"], warn: true };
  }
}

/** 全店のまとめ。同じ状態の院をまとめ、日付の新しい順・注意は後ろに並べる */
export function asOfSummary(items: { store: string; asOf: SalesAsOf | null }[]): AsOfLine[] {
  const shown = items.filter((i): i is { store: string; asOf: SalesAsOf } => i.asOf !== null);
  const groups = new Map<string, { asOf: SalesAsOf; stores: string[] }>();
  for (const { store, asOf } of shown) {
    const k = JSON.stringify(asOf);
    const g = groups.get(k);
    if (g) g.stores.push(store);
    else groups.set(k, { asOf, stores: [store] });
  }
  const order = { confirmed: 0, empty: 1, behind: 2, unknown: 3 } as const;
  const sorted = Array.from(groups.values()).sort(
    (a, b) =>
      order[a.asOf.status] - order[b.asOf.status] ||
      ("date" in b.asOf ? b.asOf.date : "").localeCompare("date" in a.asOf ? a.asOf.date : ""),
  );
  return sorted.map(({ asOf, stores }) => {
    const who = stores.length === shown.length ? `全${stores.length}院` : stores.length <= 3 ? stores.join("・") : `${stores.length}院`;
    const line = asOfLine(asOf);
    const parts = [`${who}の`, ...line.parts];
    if (asOf.status === "confirmed" && asOf.missingFrom && asOf.missingTo) {
      const range = asOf.missingFrom === asOf.missingTo ? md(asOf.missingFrom) : `${md(asOf.missingFrom)}〜${md(asOf.missingTo)}`;
      parts[parts.length - 1] += "。";
      parts.push(`${range}分は`, "まだ入っていません");
    }
    return { parts, warn: line.warn };
  });
}
