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
 *  (a) 件数・スコア: 行の NPS 件数とスコアが、元シートでその人に当たる回答の件数・スコアと同じ。
 *      その人に当たる回答＝同じ店舗で、スタッフ選択の名前がその人の表示名・名前・かなのどれかと同じ名寄せキーになるもの。
 *      名簿にいない名前は、同じ店舗・同じ名寄せキーの回答だけ。スコアは (9-10の数 − 0-6の数) ÷ 件数 × 100 の四捨五入。
 *  (b) 漏れなし: 期間内に回答がある在籍者（名簿で退職でない人）は、全員どこかの行に出ている。
 *  (c) 余計な行がない: 行は「名簿の在籍者」か「期間内に月末報告書がある人」のどちらか。さらに、その期間に
 *      NPS回答も月末報告書も（アンケート一覧は画面のファンくる件数も）無い行は余計。
 *  (d) 同じ人が二重にならない: 同じ期間・同じ画面で、名簿の同じ人に当たる行が2つ以上ない。名簿の2人以上に当たる行もない。
 *  (e) 退職者が混ざらない: 名簿で退職の人の行がない。全期間は退職月を見ない。月ごとは退職月が空欄ならどの月も、
 *      入っていればその月以降を退職とみなす。
 *
 * 名寄せキーは画面と同じ正本（normalizeStaffKey / normalizeStoreKey）を使う。名寄せの表そのものの誤りは
 * (c)(d) でしか捕まえられない（この照合の限界）。一致の決め方は緩めない（特定の人を除く例外は作らない）。
 * 結果に出すのは項目IDと match / mismatch / nodata だけ。名前・件数の中身はログにも出さない。
 */

import { parseStaffChoice, parseStoreName } from "@/hooks/useNpsData";
import { normalizeStaffKey } from "@/lib/staffNameAlias";
import { normalizeStoreKey } from "@/lib/storeKey";
import { normalizeStoreName } from "@/hooks/useMonthlyReport";
import type { ItemResult } from "./compare";

export const NPS_IDS = ["NPS-L1", "NPS-L2", "NPS-S1"] as const;
export type NpsId = (typeof NPS_IDS)[number];

const NPS_CSV_URL =
  "https://docs.google.com/spreadsheets/d/1xSm2poTIeRPFviVmINdWNWmLT5d9pXXL2XzWEQsxiRU/gviz/tq?tqx=out:csv&sheet=%E5%85%A8%E5%BA%97%E8%88%97";
const REPORT_CSV_URL =
  "https://docs.google.com/spreadsheets/d/1DXAaFk0aLDZwXq28krOcrDSiTOwd6BeTzV-xFXbLuKI/export?format=csv&gid=505478524";

export type NpsAnswer = { month: string; store: string; staff: string; score: number };
export type ReportRow = { month: string; store: string; name: string };
export type RosterPerson = { name: string; displayName: string; kana: string; store: string; retired: boolean; retiredMonth: string | null };
export type NpsSource = { answers: NpsAnswer[]; reports: ReportRow[]; roster: RosterPerson[] };

/** 画面の1行。name は画面が持つ照合用の名前（表示はしない値もある）。 */
export type NpsScreenRow = { name: string; store: string; count: number; score: string; fankuru?: number; kind: string };
/** 画面 → 期間（"all" か "YYYY-MM"）→ 行。期間を選べなかったときは null。 */
export type NpsScreenView = Record<string, NpsScreenRow[] | null>;
export type NpsScreen = { adminStaff: NpsScreenView | null; staffStaff: NpsScreenView | null; adminSurvey: NpsScreenView | null; staffSurvey: NpsScreenView | null };

export type NpsProblem = { id: NpsId; view: string; period: string; check: "a" | "b" | "c" | "d" | "e" | "period"; who: string; detail: string };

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

function prevMonth(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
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

/** 月末報告書。報告月は回答日時の前月（画面と同じ決まり）。店舗は「大阪堀江院」→「堀江院」のように短くする */
export function reportsFromCsv(text: string, shortStore: (raw: string) => string): ReportRow[] {
  const rows = parseCsv(text);
  if (rows.length < 2) return [];
  const head = rows[0].map((h) => h.trim());
  const at = head.indexOf("回答日時");
  const name = head.indexOf("氏名");
  const store = head.indexOf("所属店舗");
  if (at < 0 || name < 0 || store < 0) return [];
  const out: ReportRow[] = [];
  for (const cols of rows.slice(1)) {
    const ym = ymOf(cols[at] || "");
    const n = (cols[name] || "").trim();
    if (!ym || !n) continue;
    out.push({ month: prevMonth(ym), store: shortStore(cols[store] || ""), name: n });
  }
  return out;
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
  return !p.retiredMonth || period >= p.retiredMonth;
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
  answers: NpsAnswer[];
  reports: ReportRow[];
};

function resolve(ctx: Ctx, name: string, store: string): RosterPerson[] {
  const k = nk(name);
  if (!k) return [];
  return ctx.roster.filter((p) => sk(p.store) === sk(store) && ctx.keysOf.get(p)!.has(k));
}

function inPeriod(month: string, period: string): boolean {
  return period === "all" || month === period;
}

/** 名簿の人ごと・名簿外の名前ごとの回答（店舗つき） */
function answersFor(ctx: Ctx, period: string) {
  const byPerson = new Map<RosterPerson, number[]>();
  const offRoster = new Map<string, number[]>();
  for (const a of ctx.answers) {
    if (!inPeriod(a.month, period)) continue;
    const hit = resolve(ctx, a.staff, a.store);
    if (hit.length === 1) byPerson.set(hit[0], [...(byPerson.get(hit[0]) ?? []), a.score]);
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
      const hit = resolve(ctx, r.name, r.store);
      return hit.length === 1 && hit[0] === person;
    }
    return nk(r.name) === nk(name);
  });
}

const label = (p: RosterPerson | null, row?: NpsScreenRow) => (p ? `${p.store}/${p.displayName || p.name}` : `${row?.store}/${row?.name}（名簿外）`);

export function checkView(id: NpsId, view: string, rowsByPeriod: NpsScreenView | null, ctx: Ctx, periods: string[]): NpsProblem[] {
  const problems: NpsProblem[] = [];
  if (!rowsByPeriod) return [{ id, view, period: "-", check: "period", who: "-", detail: "画面を読めなかった" }];
  for (const period of periods) {
    const rows = rowsByPeriod[period];
    if (!rows) { problems.push({ id, view, period, check: "period", who: "-", detail: "期間を選べなかった" }); continue; }
    const { byPerson, offRoster } = answersFor(ctx, period);
    const seen = new Map<RosterPerson, number>();
    const seenKey = new Map<string, number>();
    for (const row of rows) {
      const hit = resolve(ctx, row.name, row.store);
      const person = hit.length === 1 ? hit[0] : null;
      const who = label(person, row);
      const rowKey = `${nk(row.name)}__${sk(row.store)}`;
      seenKey.set(rowKey, (seenKey.get(rowKey) ?? 0) + 1);
      if (hit.length > 1) problems.push({ id, view, period, check: "d", who, detail: `名簿の${hit.length}人に当たる行` });
      if (person) seen.set(person, (seen.get(person) ?? 0) + 1);
      // (a)
      const scores = person ? byPerson.get(person) ?? [] : offRoster.get(rowKey) ?? [];
      const expScore = npsScore(scores);
      const shownScore = row.count > 0 ? row.score : "";
      if (row.count !== scores.length || shownScore !== expScore) {
        problems.push({ id, view, period, check: "a", who, detail: `件数 画面${row.count}/元${scores.length}・スコア 画面${shownScore || "-"}/元${expScore || "-"}` });
      }
      // (e)
      if (person && retiredIn(person, period)) problems.push({ id, view, period, check: "e", who, detail: `退職者（退職月${person.retiredMonth ?? "空欄"}）` });
      // (c)
      const report = hasReport(ctx, period, row.name, row.store, person);
      if (!person && !report) problems.push({ id, view, period, check: "c", who, detail: "名簿にいない・月末報告書もない行" });
      else if (scores.length === 0 && !report && !((row.fankuru ?? 0) > 0)) problems.push({ id, view, period, check: "c", who, detail: "回答も報告書もない行" });
    }
    // (d)
    for (const [p, n] of seen) if (n > 1) problems.push({ id, view, period, check: "d", who: label(p), detail: `${n}行` });
    for (const [k, n] of seenKey) if (n > 1) problems.push({ id, view, period, check: "d", who: k, detail: `同じ名前の行が${n}行` });
    // (b)
    for (const [p, scores] of byPerson) {
      if (scores.length === 0 || p.retired) continue;
      if (!seen.has(p)) problems.push({ id, view, period, check: "b", who: label(p), detail: `回答${scores.length}件あるのに行がない` });
    }
  }
  return problems;
}

export function evaluateNps(source: NpsSource | null, screen: NpsScreen | null): { items: ItemResult[]; problems: NpsProblem[] } {
  if (!source || !screen || source.answers.length === 0 || source.roster.length === 0) {
    return { items: NPS_IDS.map((id) => ({ id, status: "nodata" as const })), problems: [] };
  }
  const ctx: Ctx = { roster: source.roster, keysOf: new Map(source.roster.map((p) => [p, personKeys(p)])), answers: source.answers, reports: source.reports };
  const staffPeriods = npsPeriods(source.answers, source.reports);
  const surveyPeriods = npsPeriods(source.answers);
  const views: [NpsId, string, NpsScreenView | null][] = [
    ["NPS-L1", "管理者/staff", screen.adminStaff],
    ["NPS-L2", "スタッフ/staff", screen.staffStaff],
    ["NPS-S1", "管理者/survey", screen.adminSurvey],
    ["NPS-S1", "スタッフ/survey", screen.staffSurvey],
  ];
  const problems = views.flatMap(([id, view, rows]) => checkView(id, view, rows, ctx, view.endsWith("/survey") ? surveyPeriods : staffPeriods));
  const items: ItemResult[] = NPS_IDS.map((id) => {
    const mine = views.filter(([v]) => v === id);
    if (mine.some(([, , rows]) => !rows)) return { id, status: "nodata" };
    return { id, status: problems.some((p) => p.id === id) ? "mismatch" : "match" };
  });
  return { items, problems };
}

/** 元データ3つをそろえる。どれかが読めなければ null（＝3項目とも nodata）。 */
export async function readNpsSource(roster: RosterPerson[] | null): Promise<NpsSource | null> {
  if (!roster) return null;
  const { nps, report } = await readNpsCsvs();
  if (!nps || !report) return null;
  const answers = npsAnswersFromCsv(nps);
  const reports = reportsFromCsv(report, normalizeStoreName);
  if (answers.length === 0 || reports.length === 0) return null;
  return { answers, reports, roster };
}
