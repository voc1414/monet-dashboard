/**
 * 採用画面の店の窓（RecruitStoreDialog）の内訳の照合。R15 / R16 / R17。
 * 画面の集計（client/src/lib/recruitSummary.ts）と窓のコードは使わず、Notion の行から数え直す。
 * 画面側は、窓を1店ずつ開いて、表示されている行（見出し・ラベル・人数）をそのまま読む。
 *
 * R15 選考中・採用予定のフェーズ別: 【採用予定】の フェーズ・うち社員/パート/未設定、【選考中（フェーズ別）】の フェーズ・選考中の計
 * R16 在籍の内訳: 【在籍の内訳】の 正社員・時短・日短・パート・雇用形態 未設定、社員の計
 * R17 終了・数えていない人: 【数えていない人】の 入社前・内定済み契約完了・空・未分類の値、【終了】の お断り・辞退・自然辞退・退職
 *
 * 1項目の中で確かめること（どれか1つでも外れたら mismatch）:
 *  (a) 人数: 窓の各行の人数が Notion から数えた人数と同じ。
 *  (b) 漏れなし: 数えて1人以上になる行が、窓に全部ある。窓を開ける店（画面の店のボタン）は全部開けて読めた。
 *  (c) 余計な行がない: 数えて0人の行（画面は0人の行を出さない決まり）や、数えに無い行が窓にない。
 *  (d) 二重にならない: 同じ窓に同じ行が2回ない。同じ店のボタンが2つない。
 *  (e) 退職者が混ざらない: 在籍は「入社済」だけを数え、「退職」は終了の行で別に数える（どちらも (a) で一致を見る）。
 * 店の窓を開けない店（席数が未設定・店舗未定）は窓が無いので比べない（画面に内訳が出ない）。
 * ただし Notion に行がある店が、ボタンにも「窓が無い店」にも無いときは (b) の漏れとして不一致にする。
 * 画面は30分おきの写しなので、写しのあとに Notion が変わると次の写しまで不一致になる（R1〜R11 と同じ）。
 * 結果に出すのは項目IDと状態だけ。店舗名・人数はログにも出さない。
 */

import type { RecruitSource } from "./recruit";
import { kind, storeKey } from "./recruit";

export const RECRUIT_DETAIL_IDS = ["R15", "R16", "R17"] as const;
type DetailId = (typeof RECRUIT_DETAIL_IDS)[number];

/** 窓の1行。"見出し|ラベル|値"（値は「3名」の形のまま） */
export type DetailLine = string;
/** 店 → 窓で読めた行（読めなかった窓は null） */
export type RecruitDetailScreen = {
  stores: Record<string, DetailLine[] | null>;
  /** 窓を開けるボタンの店（並び順のまま。二重を見るため重複も残す） */
  buttons: string[];
  /** 画面に店としてはあるが、窓が無い店（席数が未設定・店舗未定） */
  noDialog?: string[];
};

const SELECTING = ["事前ヒアリング待ち", "事前ヒアリング済み", "見学待ち", "面接予定", "空き待ち", "内定済み未契約"];
const PLANNED = ["仮入社"];
const NOT_COUNTED = ["入社前", "内定済み契約完了"];
const ENDED = ["お断り", "辞退", "自然辞退", "退職"];
const CURRENT = new Set(["入社済", ...PLANNED, ...SELECTING]);

const SECTION: Record<DetailId, string[]> = {
  R15: ["採用予定", "選考中（フェーズ別）"],
  R16: ["在籍の内訳"],
  R17: ["数えていない人", "終了"],
};

function activeKind(employment: string): "正社員" | "時短" | "日短" | "パート" | "雇用形態 未設定" {
  const e = employment.trim();
  if (e === "正社員") return "正社員";
  if (/^時短正社員[AB]?$/.test(e)) return "時短";
  if (/^日短正社員[AB]?$/.test(e)) return "日短";
  if (e === "パート") return "パート";
  return "雇用形態 未設定";
}

const n = (x: number) => `${x}名`;

/** Notion の行から、店ごとに窓に出るはずの行を作る（0人の行は出さない決まり） */
export function expectedDetailLines(src: RecruitSource): Record<string, DetailLine[]> {
  type Acc = { active: Map<string, number>; planned: Map<string, number>; plannedKind: number[]; selecting: Map<string, number>; other: Map<string, number> };
  const acc = new Map<string, Acc>();
  const get = (k: string) => {
    if (!acc.has(k)) acc.set(k, { active: new Map(), planned: new Map(), plannedKind: [0, 0, 0], selecting: new Map(), other: new Map() });
    return acc.get(k)!;
  };
  const bump = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);
  for (const r of src.rows) {
    const g = get(storeKey(r));
    const stage = r.stage.trim();
    if (stage === "入社済") bump(g.active, activeKind(r.employment));
    else if (PLANNED.includes(stage)) { bump(g.planned, stage); g.plannedKind[kind(r.employment)] += 1; }
    else if (SELECTING.includes(stage)) bump(g.selecting, stage);
    if (!CURRENT.has(stage)) bump(g.other, stage);
  }
  const out: Record<string, DetailLine[]> = {};
  for (const [store, g] of acc) {
    const lines: DetailLine[] = [];
    for (const k of ["正社員", "時短", "日短", "パート", "雇用形態 未設定"]) if ((g.active.get(k) ?? 0) > 0) lines.push(`在籍の内訳|${k}|${n(g.active.get(k)!)}`);
    const staff = (g.active.get("正社員") ?? 0) + (g.active.get("時短") ?? 0) + (g.active.get("日短") ?? 0);
    if (staff > 0) lines.push(`在籍の内訳|社員の計（正社員＋時短＋日短）|${n(staff)}`);
    for (const k of PLANNED) if ((g.planned.get(k) ?? 0) > 0) lines.push(`採用予定|${k}|${n(g.planned.get(k)!)}`);
    const [pS, pP, pU] = g.plannedKind;
    if (pS > 0) lines.push(`採用予定|うち社員|${n(pS)}`);
    if (pP > 0) lines.push(`採用予定|うちパート|${n(pP)}`);
    if (pU > 0) lines.push(`採用予定|うち雇用形態 未設定（あとには入れていない）|${n(pU)}`);
    let sel = 0;
    for (const k of SELECTING) {
      const c = g.selecting.get(k) ?? 0;
      if (c > 0) { lines.push(`選考中（フェーズ別）|${k}|${n(c)}`); sel += c; }
    }
    if (sel > 0) lines.push(`選考中（フェーズ別）|選考中の計|${n(sel)}`);
    for (const [k, c] of g.other) {
      if (c <= 0) continue;
      if (ENDED.includes(k)) lines.push(`終了|${k}|${n(c)}`);
      else lines.push(`数えていない人|${k || "採用・在籍が空"}|${n(c)}`);
    }
    out[store] = lines;
  }
  return out;
}

export type DetailProblem = { id: DetailId; store: string; check: "a" | "b" | "c" | "d"; line: string };

export function evaluateRecruitDetail(src: RecruitSource | null, screen: RecruitDetailScreen | null): { items: { id: string; status: "match" | "mismatch" | "nodata" }[]; problems: DetailProblem[] } {
  if (!src || !screen || screen.buttons.length === 0) return { items: RECRUIT_DETAIL_IDS.map((id) => ({ id, status: "nodata" as const })), problems: [] };
  const exp = expectedDetailLines(src);
  const problems: DetailProblem[] = [];
  const sectionOf = (line: string) => line.split("|")[0];
  const idOf = (line: string): DetailId | null => (RECRUIT_DETAIL_IDS.find((id) => SECTION[id].includes(sectionOf(line))) ?? null);
  const dupButtons = screen.buttons.filter((b, i) => screen.buttons.indexOf(b) !== i);
  for (const store of new Set(dupButtons)) for (const id of RECRUIT_DETAIL_IDS) problems.push({ id, store, check: "d", line: "同じ店のボタンが2つ" });
  for (const store of new Set(screen.buttons)) {
    const seen = screen.stores[store];
    if (!seen) { for (const id of RECRUIT_DETAIL_IDS) problems.push({ id, store, check: "b", line: "窓を読めなかった" }); continue; }
    const want = exp[store] ?? [];
    const mine = seen.filter((l) => idOf(l));
    // (d) 同じ行が2回
    const dup = mine.filter((l, i) => mine.indexOf(l) !== i);
    for (const l of dup) problems.push({ id: idOf(l)!, store, check: "d", line: l });
    const keyOf = (l: string) => l.split("|").slice(0, 2).join("|");
    const wantByKey = new Map(want.map((l) => [keyOf(l), l]));
    const seenByKey = new Map(mine.map((l) => [keyOf(l), l]));
    for (const [k, l] of wantByKey) {
      const s = seenByKey.get(k);
      if (!s) problems.push({ id: idOf(l)!, store, check: "b", line: l });
      else if (s !== l) problems.push({ id: idOf(l)!, store, check: "a", line: `${l} ／画面 ${s.split("|")[2]}` });
    }
    for (const [k, l] of seenByKey) if (!wantByKey.has(k)) problems.push({ id: idOf(l)!, store, check: "c", line: l });
  }
  const shown = new Set([...screen.buttons, ...(screen.noDialog ?? [])]);
  for (const [store, want] of Object.entries(exp)) {
    if (shown.has(store)) continue;
    for (const l of want) problems.push({ id: idOf(l)!, store, check: "b", line: `店が画面に無い ${l}` });
  }
  const items = RECRUIT_DETAIL_IDS.map((id) => ({ id, status: problems.some((p) => p.id === id) ? ("mismatch" as const) : ("match" as const) }));
  return { items, problems };
}
