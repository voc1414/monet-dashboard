/**
 * アンケート一覧（SurveyList）とスタッフ詳細（StaffDetail）の「期間」の扱い。
 * 2026-11-30 林さん指示「アンケート一覧と詳細の直しは出してOK」。
 *
 * 1. 一覧は、1か月・年間・期間を選んだら、その期間にNPS回答かファンくる報告がある人だけ並べる。
 *    全期間は全員（従来どおり）。名前・店舗の決め方（照合）は変えない。
 * 2. 一覧から詳細へのリンクは、1か月を選んでいるときだけ ?month=YYYY-MM を付ける
 *    （スタッフ一覧の「月末報告書 未提出」欄のリンクと同じ形）。詳細は ?month しか受け取らない。
 * 3. 詳細を ?month なしで開き、既定の月（先月）にその人のデータが無いときは、
 *    その人のデータがある最新の月で開く。選べる月はその人の月の一覧（月の欄に出る選択肢）の中だけ。
 */

/** アンケート一覧の人のキー（SurveyList の normalizeName と同じ：空白を除くだけ） */
export const surveyStaffKey = (name: string, store: string): string =>
  `${name.replace(/\s+/g, "").trim()}__${store}`;

/**
 * 期間にデータがある人だけに絞る。
 * @param months getFilterMonths の結果（"all" なら絞らない）
 * @param npsCountByKey 期間内のNPS件数（surveyStaffKey ごと）
 * @param fankuruCountByKey 期間内のファンくる件数（surveyStaffKey ごと）
 */
export function staffWithDataInPeriod<T extends { name: string; store: string }>(
  staff: T[],
  months: string[] | "all",
  npsCountByKey: Map<string, { total: number }>,
  fankuruCountByKey: Map<string, number>
): T[] {
  if (months === "all") return staff;
  return staff.filter((s) => {
    const key = surveyStaffKey(s.name, s.store);
    return (npsCountByKey.get(key)?.total ?? 0) > 0 || (fankuruCountByKey.get(key) ?? 0) > 0;
  });
}

/** 一覧 → 詳細のリンク。1か月のときだけ ?month を付ける */
export function staffDetailHref(store: string, name: string, months: string[] | "all"): string {
  const base = `/staff/${encodeURIComponent(store)}/${encodeURIComponent(name)}`;
  return months !== "all" && months.length === 1 ? `${base}?month=${months[0]}` : base;
}

/**
 * 詳細を ?month なしで開いたとき、既定の月にデータが無ければ「データがある最新の月」を返す。
 * 変える必要が無いとき（?month あり・既定の月にデータあり・その人にデータが1か月も無い）は null。
 * 返す月は必ず allMonths（その人の月の選択肢）の中の1つ＝画面で手で選べる月だけ。
 * @param allMonths その人のデータがある月（新しい順）
 */
export function fallbackDetailMonth(
  hasMonthParam: boolean,
  defaultMonths: string[] | "all",
  allMonths: string[]
): string | null {
  if (hasMonthParam) return null;
  if (defaultMonths === "all") return null;
  if (allMonths.length === 0) return null;
  if (defaultMonths.some((m) => allMonths.includes(m))) return null;
  return [...allMonths].sort().reverse()[0];
}
