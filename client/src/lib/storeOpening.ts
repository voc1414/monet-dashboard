/*
 * 店舗マスタの開店日から決めること（2026-11-28 点検で追加）。
 *
 * ■ HPB（ホットペッパービューティー）掲載費をいつの月から計上するか
 *
 * 開店前の店は掲載費が発生しないので、開始月より前の月には計上しない（Ads.tsx の既存方針）。
 * これまでは開始月を手書きの表（HPB_START_MONTH）だけで持っていたため、表に無い新店
 * （本通り院 2026-12-21 開店予定・高崎院／芦屋院 開店日未定）まで「最初から掲載」扱いになり、
 * 過去30日で各 ¥110,000 が合計に入って CPA を悪化させていた。
 *
 * 決め方（上から順に）:
 *   1. 手書きの表にある店 → その月（林さん確認済みの値を優先）
 *   2. 店舗マスタ（Notion「DB_monet店舗一覧」の写し）に開店日がある店 → 開店日の月
 *   3. 店舗マスタにあるが開店日が未定の店 → 計上しない（null）
 *   4. 店舗マスタに無い店 → 最初から掲載（""＝どの月も計上）
 */
import { STORE_MASTER } from "@/data/storeMaster";

/** "" = すべての月を計上、null = 計上しない、"YYYY-MM" = その月から計上 */
export function hpbStartMonth(
  storeName: string,
  explicit: Record<string, string>,
  key: (name: string) => string,
  master: readonly { name: string; openedOn: string | null }[] = STORE_MASTER,
): string | null {
  const k = key(storeName);
  const fromTable = Object.entries(explicit).find(([name]) => key(name) === k)?.[1];
  if (fromTable) return fromTable;
  const row = master.find((s) => key(s.name) === k);
  if (!row) return "";
  if (!row.openedOn) return null;
  return row.openedOn.slice(0, 7);
}

/**
 * その月の末日までに開店していた店か（店舗一覧で、開店前の月に「—」だけのカードを出さないため）。
 * 店舗マスタに無い店は判定できないので true（今までどおり出す）。開店日未定の店は false。
 */
export function openedByMonth(
  storeName: string,
  ym: string,
  master: readonly { name: string; openedOn: string | null }[] = STORE_MASTER,
): boolean {
  const row = master.find((s) => s.name === storeName);
  if (!row) return true;
  if (!row.openedOn) return false;
  return row.openedOn <= `${ym}-31`;
}

/**
 * since〜until の各月を、その月の日数と期間に入っている日数つきで渡す。
 * HPB掲載費と新規売上は同じ割合で按分する（ここを共有してずれないようにする）。
 */
function forEachMonthOverlap(
  since: string,
  until: string,
  visit: (ym: string, daysInMonth: number, daysSelected: number) => void,
): void {
  if (!since || !until || since > until) return;
  const [sy, sm, sd] = since.split("-").map(Number);
  const [uy, um, ud] = until.split("-").map(Number);
  let y = sy;
  let m = sm;
  for (let i = 0; i < 400 && (y < uy || (y === uy && m <= um)); i++) {
    const ym = `${y}-${String(m).padStart(2, "0")}`;
    const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const from = y === sy && m === sm ? sd : 1;
    const to = y === uy && m === um ? ud : days;
    visit(ym, days, to - from + 1);
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
}

/**
 * HPB掲載費を選択期間の日数で按分して返す。
 * 月額 × (その月のうち期間に入っている日数 ÷ その月の日数) を、掲載している月だけ足す。
 * 暦の1か月をまるごと選んだときは月額ちょうどになる。
 * 「過去30日（10/29〜11/27）」のように月をまたぐと、今までは2か月分（¥110,000）を足していた。
 * start: "" = すべての月を計上、"YYYY-MM" = その月から計上
 */
export function proratedMonthlyFee(fee: number, since: string, until: string, start: string): number {
  let total = 0;
  forEachMonthOverlap(since, until, (ym, days, selected) => {
    if (!start || ym >= start) total += (fee * selected) / days;
  });
  return Math.round(total);
}

/**
 * 月ごとの金額（新規売上など）を、HPB掲載費と同じ日数の割合で按分して合計する。
 * 暦の1か月をまるごと選んだときは、その月の金額ちょうどになる。
 */
export function proratedMonthlyAmounts(byMonth: Record<string, number>, since: string, until: string): number {
  let total = 0;
  forEachMonthOverlap(since, until, (ym, days, selected) => {
    const amount = byMonth[ym] ?? 0;
    if (amount) total += (amount * selected) / days;
  });
  return Math.round(total);
}
