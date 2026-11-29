/**
 * TimeRex登録後2か月・確認待ち（自然辞退の②）の判定。
 * GAS の parseNotionDate_ / jstYmd_ / addCalendarMonthsYmd_ と同じ規則（暦月。60日ではない）。
 * 写しにも照合結果にも、名前・ページID・日付は出さない（使うのは件数だけ）。
 */

const WAIT = "事前ヒアリング待ち";
const DONE = "事前ヒアリング済み";

/** 日付だけの値（YYYY-MM-DD）はタイムゾーンを動かさない。時刻付きは Asia/Tokyo の暦日。 */
export function notionDateToTokyoYmd(raw: string | null | undefined): string | null {
  const t = String(raw ?? "").trim();
  if (!t) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const d = new Date(t);
  if (Number.isNaN(d.getTime())) return null;
  return tokyoYmd(d);
}

/** yyyy-MM-dd に暦月を足す。同じ日が無い月は末日（7/31＋2か月→9/30）。 */
export function addCalendarMonthsYmd(ymd: string, months: number): string {
  const p = ymd.split("-");
  let y = Number(p[0]);
  let m = Number(p[1]);
  let day = Number(p[2]);
  m += months;
  while (m > 12) {
    y += 1;
    m -= 12;
  }
  while (m < 1) {
    y -= 1;
    m += 12;
  }
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  if (day > last) day = last;
  return `${y}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function tokyoYmd(d: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

/**
 * ②: 採用・在籍が事前ヒアリング待ち／済みで、事前ヒアリング日時があり、
 * その Asia/Tokyo の日付＋2暦月を todayYmd が迎えている。
 * 日時が空で申込日だけの人（①）は含めない。
 */
export function isHearingReviewPending(
  stage: string,
  hearingAt: string | null | undefined,
  todayYmd: string,
): boolean {
  if (stage !== WAIT && stage !== DONE) return false;
  const start = notionDateToTokyoYmd(hearingAt);
  if (!start) return false;
  return todayYmd >= addCalendarMonthsYmd(start, 2);
}

export function countHearingReviewPending(
  rows: { stage: string; hearingAt?: string | null }[],
  todayYmd: string,
): number {
  return rows.filter((r) => isHearingReviewPending(r.stage, r.hearingAt, todayYmd)).length;
}
