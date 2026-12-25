import { STORE_MASTER } from "@/data/storeMaster";
import { parseStoreHistory, spanCoversMonth, type StoreSpan } from "../../client/src/lib/staffStoreHistory";
/**
 * NPS の照合（NPS-L1 / NPS-L2 / NPS-S1）。2026-11-30 林さん「自動照合まだなの?」（21:34）。
 *
 * 元データ: NPS回答シート（全店舗タブ）・Notion 全スタッフ一覧（ダッシュボード対象）・月末報告書。
 * 画面: 本番の各ページの行に付いた data-verify-* 属性（見た目は変えない）。
 * 期間: 全期間と、NPS回答がある月のすべて。期間ごとに全行を比べ、1つでも外れたらその項目は不一致。
 *
 * NPS-L1 管理者 /staff スタッフ一覧（本表＋「月末報告書なし」の行）
 * NPS-L2 スタッフ /staff スタッフ一覧（本表＋「月末報告書 未提出」欄）
 * NPS-S1 /survey アンケート一覧（管理者とスタッフの両方）
 *
 * 1項目の中で確かめること（どれか1つでも外れたら mismatch）:
 *  店舗は元データの行ごとの店舗で見る（画面も行ごとの店舗で出す）。名簿で見るのは「その人がいるか」「退職したか」と、
 *  「その月にどの店にいたか」。その月にいた店＝名簿の「店舗の履歴」でその月を含む区間の店舗。履歴が空、または
 *  その月を含む区間が無ければ名簿の「店舗」。行（回答・報告書）の店舗がこれと同じときだけその人に当てる。
 *  店舗の履歴の書き方: 「福島院 〜2026-09 / 堀江院 2026-10〜」（区間は「店舗 開始月〜終了月」、どちらかは省略可、
 *  区切りは「/」）。読めない書き方・重なる区間があれば、3項目とも不一致にする（黙って名簿の店舗に戻さない）。
 *  全期間は、月ごとに当てた結果を足す（全期間の行の店舗は、その人がどれかの月にいた店であること）。
 *  名前がその人に当たる＝表示名・名前・かなのどれかと同じ名寄せキー。同じ呼び名の人が何人いても、その月にその店に
 *  いた人だけが残る（Hiromi・Mika などを取り違えない）。
 *  (a) 件数・スコア: 行の NPS 件数とスコアが、元シートでその人・その店舗に当たる回答の件数・スコアと同じ。
 *      名簿にいない名前は、同じ店舗・同じ名寄せキーの回答だけ。スコアは (9-10の数 − 0-6の数) ÷ 件数 × 100 の四捨五入。
 *  (b) 漏れなし: 期間内に回答がある在籍者（名簿で退職でない人）は、全員どこかの行に出ている。
 *  (c) 余計な行がない: 行は「名簿の在籍者」か「期間内に月末報告書がある人」のどちらか。さらに、その期間に
 *      NPS回答も月末報告書も（アンケート一覧は画面のファンくる件数も）無い行は余計。
 *  (d) 同じ人が二重にならない: 同じ期間・同じ画面で、名簿の同じ人に当たる行が2つ以上ない。名簿の2人以上に当たる行もない。
 *  (e) 退職者が混ざらない: 名簿で退職の人の行がない。全期間は退職月を見ない。月ごとは退職月が空欄ならどの月も、
 *      入っていればその月以降を退職とみなす。
 *
 * 店舗別（NPS-S1 に含める。項目は増やさない）: /survey（管理者・スタッフ）の「店舗別NPS」と管理者の店舗一覧（/）の
 *  店舗ごとの件数・スコアが、担当の選択なし・数字だけの回答も含む元の回答とそれぞれ同じ。3画面とも元と同じなら、
 *  画面どうしも同じ。店舗一覧に出ない店（その月に開店していない・店舗マスタに無い）は店舗一覧では見ない（2026-12-25）。
 *
 * 名寄せキーは画面と同じ正本（normalizeStaffKey / normalizeStoreKey）を使う。名寄せの表そのものの誤りは
 * (c)(d) でしか捕まえられない（この照合の限界）。一致の決め方は緩めない（特定の人を除く例外は作らない）。
 * 結果に出すのは項目IDと match / mismatch / nodata だけ。名前・件数の中身はログにも出さない。
 */

import { readFileSync } from "node:fs";
import { dirname, resolve as resolvePath } from "node:path";
import { fileURLToPath } from "node:url";
import { parseStaffChoice, parseStoreName, readStaffRelease, type NpsStaffRelease } from "@/hooks/useNpsData";
import { readApprovedStoreRelease, type NpsStoreRelease } from "@/lib/npsStoreRelease";
import { canonicalizeStaffName, normalizeStaffKey } from "@/lib/staffNameAlias";
import { normalizeStoreKey } from "@/lib/storeKey";
import { getReportMonth, isAfterStartDate, normalizeStoreName } from "@/hooks/useMonthlyReport";
import { cellOf, resolveReportColumns } from "@/lib/reportColumns";
import { isTestReportRow } from "@/lib/testDataFilter";
import { buildReportLineIdResolver, buildReportTransferNameResolver, resolveReportRosterName, surveyStaffInStore } from "@/lib/stylistAlias";
import type { ItemResult } from "./compare";

export const NPS_IDS = ["NPS-L1", "NPS-L2", "NPS-S1"] as const;
export type NpsId = (typeof NPS_IDS)[number];

const NPS_CSV_URL =
  "https://docs.google.com/spreadsheets/d/1xSm2poTIeRPFviVmINdWNWmLT5d9pXXL2XzWEQsxiRU/gviz/tq?tqx=out:csv&sheet=%E5%85%A8%E5%BA%97%E8%88%97";
const REPORT_CSV_URL =
  "https://docs.google.com/spreadsheets/d/1DXAaFk0aLDZwXq28krOcrDSiTOwd6BeTzV-xFXbLuKI/export?format=csv&gid=505478524";

export type NpsAnswer = { month: string; store: string; staff: string; score: number };
/** 店舗別に数える回答。担当の選択なしも含む。日付が読めない行は month が ""（全期間だけに入る。画面と同じ） */
export type NpsStoreAnswer = { month: string; store: string; score: number };
export type ReportRow = { month: string; store: string; name: string };
export type RosterPerson = { name: string; displayName: string; kana: string; store: string; retired: boolean; retiredMonth: string | null; storeHistory?: string };
/** releaseOk: 公開したスタッフ別の集計が店舗別の集計と合っているか（12月以降）。false なら3項目とも不一致。 */
export type NpsSource = { answers: NpsAnswer[]; storeAnswers: NpsStoreAnswer[]; reports: ReportRow[]; roster: RosterPerson[]; releaseOk?: boolean };

/** 画面の1行。name は画面が持つ照合用の名前（表示はしない値もある）。 */
export type NpsScreenRow = { name: string; store: string; count: number; score: string; fankuru?: number; kind: string };
/** 画面 → 期間（"all" か "YYYY-MM"）→ 行。期間を選べなかったときは null。 */
export type NpsScreenView = Record<string, NpsScreenRow[] | null>;
/** 店舗別の1行 */
export type NpsStoreRow = { store: string; count: number; score: string };
export type NpsStoreView = Record<string, NpsStoreRow[] | null>;
export type NpsScreen = {
  adminStaff: NpsScreenView | null; staffStaff: NpsScreenView | null; adminSurvey: NpsScreenView | null; staffSurvey: NpsScreenView | null;
  adminSurveyStores: NpsStoreView | null; staffSurveyStores: NpsStoreView | null; homeStores: NpsStoreView | null;
};

export type NpsProblem = { id: NpsId; view: string; period: string; check: "a" | "b" | "c" | "d" | "e" | "period" | "history" | "sum" | "store"; who: string; detail: string };

// ---------- 元データの読み取り ----------

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let cur = "";
  let row: string[] = [];
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cur += '"'; i++; } else q = false;
      } else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") { row.push(cur); cur = ""; }
    else if (ch === "\n") { row.push(cur); cur = ""; rows.push(row); row = []; }
    else if (ch !== "\r") cur += ch;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

function ymOf(date: string): string | null {
  const m = /^(\d{4})[-/](\d{1,2})/.exec(date.trim());
  return m ? `${m[1]}-${m[2].padStart(2, "0")}` : null;
}

export function npsAnswersFromCsv(text: string): NpsAnswer[] {
  const rows = parseCsv(text);
  const out: NpsAnswer[] = [];
  for (const cols of rows.slice(1)) {
    const month = ymOf(cols[1] || "");
    const staff = parseStaffChoice(cols[4] || "").trim();
    if (!month || !staff || staff === "選択しない") continue;
    out.push({ month, store: parseStoreName(cols[2] || ""), staff, score: parseInt(cols[5] || "0", 10) });
  }
  return out;
}

/** 店舗別に数える回答（担当の選択なし・数字だけも含む） */
export function npsStoreAnswersFromCsv(text: string): NpsStoreAnswer[] {
  return parseCsv(text).slice(1).flatMap((cols) => {
    const store = parseStoreName(cols[2] || "").trim();
    return store ? [{ month: ymOf(cols[1] || "") ?? "", store, score: parseInt(cols[5] || "0", 10) }] : [];
  });
}

/** 月末報告書。報告月は回答日時の前月（画面と同じ決まり）。店舗は「大阪堀江院」→「堀江院」のように短くする */
export function reportsFromCsv(text: string, shortStore: (raw: string) => string): ReportRow[] {
  const rows = parseCsv(text);
  if (rows.length < 2) return [];
  const { index } = resolveReportColumns(rows[0], rows.slice(1));
  if (index.answerDate < 0 || index.name < 0 || index.store < 0) return [];
  const raw = rows.slice(1).flatMap((cols) => {
    const submittedAt = cellOf(cols, index, "answerDate");
    if (!isAfterStartDate(submittedAt) || isTestReportRow(cols, index)) return [];
    const reportMonth = getReportMonth(submittedAt);
    const name = cellOf(cols, index, "name").trim();
    if (!reportMonth || !name) return [];
    return [{
      reportMonth,
      name,
      storeNormalized: shortStore(cellOf(cols, index, "store")),
      lineUserId: cellOf(cols, index, "lineUserId"),
      sourceAnswererId: cellOf(cols, index, "answererId"),
      lineName: cellOf(cols, index, "lineName"),
    }];
  });
  // Identifiers stay in memory solely to resolve verified prior submissions.
  const resolveTransfer = buildReportTransferNameResolver(raw);
  // 画面と同じ順: LINE ユーザーIDで本人が決まればそれを使い、決まらなければ名前で照合する
  const resolveByLine = buildReportLineIdResolver();
  return raw.map((row) => {
    const alias = canonicalizeStaffName(row.name);
    const name = resolveByLine(row) ?? (alias !== row.name ? alias :
      resolveReportRosterName(row.name, row.lineName, row.storeNormalized) ?? resolveTransfer(row) ?? row.name);
    return { month: row.reportMonth, store: row.storeNormalized, name };
  });
}

export async function readNpsCsvs(): Promise<{ nps: string | null; report: string | null }> {
  const get = async (url: string, label: string) => {
    try {
      const res = await fetch(url);
      if (!res.ok) { console.log(`nps-read-failed ${label} ${res.status}`); return null; }
      return await res.text();
    } catch {
      console.log(`nps-read-failed ${label}`);
      return null;
    }
  };
  const [nps, report] = await Promise.all([get(NPS_CSV_URL, "nps"), get(REPORT_CSV_URL, "report")]);
  return { nps, report };
}

// ---------- 照合 ----------

const sk = (s: string) => normalizeStoreKey(s);
const nk = (s: string) => normalizeStaffKey(s);

function personKeys(p: RosterPerson): Set<string> {
  return new Set([p.displayName, p.name, p.kana].filter((s) => s && s.trim()).map(nk).filter(Boolean));
}

function npsScore(scores: number[]): string {
  if (scores.length === 0) return "";
  const pro = scores.filter((s) => s >= 9).length;
  const det = scores.filter((s) => s <= 6).length;
  return String(Math.round(((pro - det) / scores.length) * 100));
}

function retiredIn(p: RosterPerson, period: string): boolean {
  if (!p.retired) return false;
  if (period === "all") return true;
  return !!p.retiredMonth && period >= p.retiredMonth;
}

/**
 * 比べる期間。全期間と、NPS回答（スタッフ選択あり）がある月。スタッフ一覧は月末報告書がある月も足す
 * （画面はどちらの月も選べる作り）。アンケート一覧は NPS の月だけ（ファンくるだけの月はこの照合では読まない）。
 */
export function npsPeriods(answers: NpsAnswer[], reports: ReportRow[] = []): string[] {
  return ["all", ...Array.from(new Set([...answers.map((a) => a.month), ...reports.map((r) => r.month)])).sort()];
}

type Ctx = {
  roster: RosterPerson[];
  keysOf: Map<RosterPerson, Set<string>>;
  /** その人の店舗の履歴（読めたもの） */
  historyOf: Map<RosterPerson, StoreSpan[]>;
  /** 元データにある月（回答・報告書） */
  months: string[];
  answers: NpsAnswer[];
  reports: ReportRow[];
};

export { parseStoreHistory } from "../../client/src/lib/staffStoreHistory";
/** その月にその人がいた店（名寄せキー） */
function storeAt(ctx: Ctx, p: RosterPerson, month: string): Set<string> {
  const spans = ctx.historyOf.get(p) ?? [];
  if (spans.length === 0) return new Set([sk(p.store)]);
  // 月の途中で移った月は両方の店。履歴があってどの区間にもかからない月は、今の店とみなす（従来どおり）
  const hit = spans.filter((span) => spanCoversMonth(span, month)).map((span) => span.store);
  return new Set(hit.length ? hit : [sk(p.store)]);
}

/** 全期間：どれかの月にその人がいた店 */
function storesEver(ctx: Ctx, p: RosterPerson): Set<string> {
  const out = new Set<string>();
  for (const m of ctx.months) for (const st of storeAt(ctx, p, m)) out.add(st);
  if (ctx.months.length === 0) out.add(sk(p.store));
  return out;
}

/** 名前・店舗・期間（"all" か "YYYY-MM"）からその人を探す */
function resolve(ctx: Ctx, name: string, store: string, period: string): RosterPerson[] {
  const k = nk(name);
  if (!k) return [];
  const st = sk(store);
  return ctx.roster.filter((p) => ctx.keysOf.get(p)!.has(k) && (period === "all" ? storesEver(ctx, p) : storeAt(ctx, p, period)).has(st));
}

const personAt = (ctx: Ctx, p: RosterPerson, store: string) => `${ctx.roster.indexOf(p)}__${sk(store)}`;

function inPeriod(month: string, period: string): boolean {
  return period === "all" || month === period;
}

/** 名簿の人ごと・名簿外の名前ごとの回答（店舗つき） */
function answersFor(ctx: Ctx, period: string) {
  // その人・その店舗ごと（異動した人は店舗ごとに別の行になる。画面も同じ）
  const byPerson = new Map<string, { person: RosterPerson; store: string; scores: number[] }>();
  const offRoster = new Map<string, number[]>();
  for (const a of ctx.answers) {
    if (!inPeriod(a.month, period)) continue;
    const hit = resolve(ctx, a.staff, a.store, a.month);
    if (hit.length === 1) {
      const key = personAt(ctx, hit[0], a.store);
      const cur = byPerson.get(key) ?? { person: hit[0], store: a.store, scores: [] };
      cur.scores.push(a.score);
      byPerson.set(key, cur);
    }
    else {
      // 名簿の2人に当たる回答は分けられないので名簿外として数える（(d) で行のほうが不一致になる）
      const key = `${nk(a.staff)}__${sk(a.store)}`;
      offRoster.set(key, [...(offRoster.get(key) ?? []), a.score]);
    }
  }
  return { byPerson, offRoster };
}

function hasReport(ctx: Ctx, period: string, name: string, store: string, person: RosterPerson | null): boolean {
  return ctx.reports.some((r) => {
    if (!inPeriod(r.month, period) || sk(r.store) !== sk(store)) return false;
    if (person) {
      const hit = resolve(ctx, r.name, r.store, r.month);
      return hit.length === 1 && hit[0] === person;
    }
    return nk(r.name) === nk(name);
  });
}

const label = (p: RosterPerson | null, row?: NpsScreenRow) => (p ? `${row?.store ?? p.store}/${p.displayName || p.name}` : `${row?.store}/${row?.name}（名簿外）`);

export function checkView(id: NpsId, view: string, rowsByPeriod: NpsScreenView | null, ctx: Ctx, periods: string[]): NpsProblem[] {
  const problems: NpsProblem[] = [];
  if (!rowsByPeriod) return [{ id, view, period: "-", check: "period", who: "-", detail: "画面を読めなかった" }];
  for (const period of periods) {
    const rows = rowsByPeriod[period];
    if (!rows) { problems.push({ id, view, period, check: "period", who: "-", detail: "期間を選べなかった" }); continue; }
    const { byPerson, offRoster } = answersFor(ctx, period);
    const seen = new Map<string, { person: RosterPerson; n: number }>();
    const seenKey = new Map<string, number>();
    for (const row of rows) {
      const hit = resolve(ctx, row.name, row.store, period);
      const person = hit.length === 1 ? hit[0] : null;
      const who = label(person, row);
      const rowKey = `${nk(row.name)}__${sk(row.store)}`;
      seenKey.set(rowKey, (seenKey.get(rowKey) ?? 0) + 1);
      if (hit.length > 1) problems.push({ id, view, period, check: "d", who, detail: `名簿の${hit.length}人に当たる行` });
      const at = person ? personAt(ctx, person, row.store) : "";
      if (person) seen.set(at, { person, n: (seen.get(at)?.n ?? 0) + 1 });
      // (a)
      const scores = person ? byPerson.get(at)?.scores ?? [] : offRoster.get(rowKey) ?? [];
      const expScore = npsScore(scores);
      const shownScore = row.count > 0 ? row.score : "";
      if (row.count !== scores.length || shownScore !== expScore) {
        problems.push({ id, view, period, check: "a", who, detail: `件数 画面${row.count}/元${scores.length}・スコア 画面${shownScore || "-"}/元${expScore || "-"}` });
      }
      // (e)
      const report = hasReport(ctx, period, row.name, row.store, person);
      if (person && retiredIn(person, period)) problems.push({ id, view, period, check: "e", who, detail: `退職者（退職月${person.retiredMonth ?? "空欄"}）` });
      // (c)
      if (!person && !report) problems.push({ id, view, period, check: "c", who, detail: "名簿にいない・月末報告書もない行" });
      else if (scores.length === 0 && !report && !((row.fankuru ?? 0) > 0)) problems.push({ id, view, period, check: "c", who, detail: "回答も報告書もない行" });
    }
    // (d)
    for (const { person: p, n } of seen.values()) if (n > 1) problems.push({ id, view, period, check: "d", who: label(p), detail: `${n}行` });
    for (const [k, n] of seenKey) if (n > 1) problems.push({ id, view, period, check: "d", who: k, detail: `同じ名前の行が${n}行` });
    // (b)
    for (const [at, { person: p, scores }] of byPerson) {
      if (scores.length === 0 || p.retired) continue;
      if (!seen.has(at)) problems.push({ id, view, period, check: "b", who: label(p), detail: `回答${scores.length}件あるのに行がない` });
    }
  }
  return problems;
}

/** 店舗一覧（/）にその期間に出る店か。開店日は画面と同じ店舗マスタで見る */
function onStoreList(store: string, lastMonth: string): boolean {
  return STORE_MASTER.some((s) => s.name === store && !!s.openedOn && s.openedOn <= `${lastMonth}-31`);
}

/** 店舗ごとの件数・スコアが元の回答と同じか。listed は「その画面に出るはずの店か」 */
export function checkStoreView(
  view: string, rowsByPeriod: NpsStoreView | null, answers: NpsStoreAnswer[], periods: string[], listed: (store: string, period: string) => boolean,
): NpsProblem[] {
  const id = "NPS-S1" as const;
  if (!rowsByPeriod) return [{ id, view, period: "-", check: "period", who: "-", detail: "画面を読めなかった" }];
  const problems: NpsProblem[] = [];
  for (const period of periods) {
    const rows = rowsByPeriod[period];
    if (!rows) { problems.push({ id, view, period, check: "period", who: "-", detail: "期間を選べなかった" }); continue; }
    const expected = new Map<string, number[]>();
    for (const a of answers) if (inPeriod(a.month, period)) expected.set(a.store, [...(expected.get(a.store) ?? []), a.score]);
    const seen = new Set<string>();
    for (const row of rows) {
      if (seen.has(row.store)) problems.push({ id, view, period, check: "store", who: row.store, detail: "同じ店舗が2行" });
      seen.add(row.store);
      const scores = expected.get(row.store) ?? [];
      if (row.count !== scores.length || (row.count > 0 ? row.score : "") !== npsScore(scores)) {
        problems.push({ id, view, period, check: "store", who: row.store, detail: `件数 画面${row.count}/元${scores.length}` });
      }
    }
    for (const [store, scores] of expected) {
      if (!seen.has(store) && listed(store, period)) problems.push({ id, view, period, check: "store", who: store, detail: `回答${scores.length}件あるのに行がない` });
    }
  }
  return problems;
}

export function evaluateNps(source: NpsSource | null, screen: NpsScreen | null): { items: ItemResult[]; problems: NpsProblem[] } {
  if (!source || !screen || source.answers.length === 0 || source.roster.length === 0) {
    return { items: NPS_IDS.map((id) => ({ id, status: "nodata" as const })), problems: [] };
  }
  const keysOf = new Map(source.roster.map((p) => [p, personKeys(p)]));
  const months = Array.from(new Set([...source.answers.map((a) => a.month), ...source.reports.map((r) => r.month)])).sort();
  const historyOf = new Map<RosterPerson, StoreSpan[]>();
  const badHistory: RosterPerson[] = [];
  for (const p of source.roster) {
    const spans = parseStoreHistory(p.storeHistory);
    if (spans === null) badHistory.push(p);
    historyOf.set(p, spans ?? []);
  }
  const ctx: Ctx = { roster: source.roster, keysOf, historyOf, months, answers: source.answers, reports: source.reports };
  const staffPeriods = npsPeriods(source.answers, source.reports);
  const surveyPeriods = npsPeriods(source.answers);
  const views: [NpsId, string, NpsScreenView | null][] = [
    ["NPS-L1", "管理者/staff", screen.adminStaff],
    ["NPS-L2", "スタッフ/staff", screen.staffStaff],
    ["NPS-S1", "管理者/survey", screen.adminSurvey],
    ["NPS-S1", "スタッフ/survey", screen.staffSurvey],
  ];
  const problems: NpsProblem[] = badHistory.flatMap((p) => NPS_IDS.map((id) => ({ id, view: "-", period: "-", check: "history" as const, who: label(p), detail: "店舗の履歴が読めない" })));
  if (source.releaseOk === false) {
    problems.push(...NPS_IDS.map((id) => ({ id, view: "-", period: "-", check: "sum" as const, who: "-", detail: "スタッフ別の集計が店舗別の集計と合わない" })));
  }
  problems.push(...views.flatMap(([id, view, rows]) => checkView(id, view, rows, ctx, view.endsWith("/survey") ? surveyPeriods : staffPeriods)));
  const lastMonth = surveyPeriods[surveyPeriods.length - 1];
  const storeViews: [string, NpsStoreView | null, (store: string, period: string) => boolean][] = [
    ["管理者/survey 店舗別", screen.adminSurveyStores, () => true],
    ["スタッフ/survey 店舗別", screen.staffSurveyStores, () => true],
    ["管理者/ 店舗一覧", screen.homeStores, (store, period) => onStoreList(store, period === "all" ? lastMonth : period)],
  ];
  problems.push(...storeViews.flatMap(([view, rows, listed]) => checkStoreView(view, rows, source.storeAnswers, surveyPeriods, listed)));
  const items: ItemResult[] = NPS_IDS.map((id) => {
    const mine = views.filter(([v]) => v === id);
    if (mine.some(([, , rows]) => !rows) || (id === "NPS-S1" && storeViews.some(([, rows]) => !rows))) return { id, status: "nodata" };
    return { id, status: problems.some((p) => p.id === id) ? "mismatch" : "match" };
  });
  return { items, problems };
}

/** 元データ3つをそろえる。どれかが読めなければ null（＝3項目とも nodata）。 */
export async function readNpsSource(roster: RosterPerson[] | null): Promise<NpsSource | null> {
  if (!roster) return null;
  const { nps, report } = await readNpsCsvs();
  if (!nps || !report) return null;
  const release = readNpsReleaseFiles();
  // 画面と同じく、担当者名を店舗の中で名簿の人にそろえてから数える（useNpsData.withStaffInStore）
  const answers = mergeReleaseAnswers(npsAnswersFromCsv(nps), release.approvedStaff, release.provisionalStaff)
    .map((a) => ({ ...a, staff: surveyStaffInStore(a.store, a.staff) }));
  const storeAnswers = mergeReleaseStoreAnswers(npsStoreAnswersFromCsv(nps), release.approvedStaff, release.provisionalStaff);
  const reports = reportsFromCsv(report, normalizeStoreName);
  if (answers.length === 0 || reports.length === 0) return null;
  return { answers, storeAnswers, reports, roster, releaseOk: npsReleaseConsistent(release) };
}

// ---------- 12月以降の公開集計（画面と同じファイル） ----------

const NPS_DIR = resolvePath(dirname(fileURLToPath(import.meta.url)), "../../client/public/nps");

export type NpsReleaseFiles = {
  approvedStaff: NpsStaffRelease | null; provisionalStaff: NpsStaffRelease | null;
  approvedStores: NpsStoreRelease | null; provisionalStores: NpsStoreRelease | null;
  /** スタッフ別のファイルはあるのに読めなかった */
  unreadable: boolean;
};

function readJson(name: string): { present: boolean; value: unknown } {
  try {
    return { present: true, value: JSON.parse(readFileSync(resolvePath(NPS_DIR, name), "utf8")) };
  } catch (e) {
    return { present: (e as NodeJS.ErrnoException)?.code !== "ENOENT", value: null };
  }
}

export function readNpsReleaseFiles(): NpsReleaseFiles {
  const as = readJson("approved-staff.json"), ps = readJson("provisional-staff.json");
  const approvedStaff = as.present ? readStaffRelease(as.value) : null;
  const provisionalStaff = ps.present ? readStaffRelease(ps.value) : null;
  return {
    approvedStaff, provisionalStaff,
    approvedStores: readApprovedStoreRelease(readJson("approved-stores.json").value),
    provisionalStores: readApprovedStoreRelease(readJson("provisional-stores.json").value),
    unreadable: (as.present && !approvedStaff) || (ps.present && !provisionalStaff),
  };
}

/** 公開集計（照合済みと切替直後）を、点数1件ずつに開く */
function releaseAnswers(approved: NpsStaffRelease | null, provisional: NpsStaffRelease | null): NpsAnswer[] {
  if (!approved) return [];
  const releases = [approved, ...(provisional && provisional.fromMonth === approved.fromMonth ? [provisional] : [])];
  return releases.flatMap((rel) => rel.rows.flatMap((r) =>
    r.scores.flatMap((n, score) => Array.from({ length: n }, () => ({ month: r.month, store: r.store, staff: parseStaffChoice(r.staff).trim(), score })))));
}

/** 画面と同じく、前のシートの回答に公開集計の点数を足す（担当なしは数えない）。切替月以降の前のシートの回答も残す。 */
export function mergeReleaseAnswers(legacy: NpsAnswer[], approved: NpsStaffRelease | null, provisional: NpsStaffRelease | null): NpsAnswer[] {
  return [...legacy, ...releaseAnswers(approved, provisional).filter((a) => a.staff && a.staff !== "選択しない")];
}

/** 店舗別。担当なしも数える。 */
export function mergeReleaseStoreAnswers(legacy: NpsStoreAnswer[], approved: NpsStaffRelease | null, provisional: NpsStaffRelease | null): NpsStoreAnswer[] {
  return [...legacy, ...releaseAnswers(approved, provisional).map(({ month, store, score }) => ({ month, store, score }))];
}

/** スタッフ別を店・月で足すと、店舗別の件数と（推奨−批判）に一致するか。照合済みと受付中をそれぞれ見る。 */
export function npsReleaseConsistent(f: NpsReleaseFiles): boolean {
  if (f.unreadable) return false;
  const pairs: [NpsStaffRelease | null, NpsStoreRelease | null][] = [[f.approvedStaff, f.approvedStores], [f.provisionalStaff, f.provisionalStores]];
  for (const [staff, stores] of pairs) {
    if (!staff) continue;
    if (!stores || stores.fromMonth !== staff.fromMonth) return false;
    const sum = new Map<string, { n: number; b: number }>();
    for (const r of staff.rows) {
      const k = `${r.month}\t${r.store}`;
      const t = sum.get(k) ?? { n: 0, b: 0 };
      r.scores.forEach((c, score) => { t.n += c; t.b += score >= 9 ? c : score <= 6 ? -c : 0; });
      sum.set(k, t);
    }
    if (sum.size !== stores.rows.length) return false;
    for (const r of stores.rows) {
      const t = sum.get(`${r.month}\t${r.store}`);
      if (!t || t.n !== r.responses || t.b !== r.balance) return false;
    }
  }
  return true;
}
