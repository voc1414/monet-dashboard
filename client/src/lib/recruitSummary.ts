/**
 * 採用画面（/recruit）の集計。入力は data/recruitSummary.json（Notion「全スタッフ一覧」の件数だけの写し）。
 *
 * scripts/sync-recruit-summary.mjs が「店舗・希望店舗・雇用形態・採用・在籍・採用ステータス・ダッシュボード対象」の
 * 組み合わせごとの件数（cells）を書き出す。数字はすべて cells から数える（名前の一覧からは数えない）。
 * 名前（people）は data/recruitNameStages.json の stages にある「採用・在籍」の人だけ（2026-11-29 時点は入社済だけ）。
 * 応募者（採用予定・選考中・内定未契約）の名前は写さない・出さない。名前は店舗の行を開いたときだけ出す。
 * reviewPending は「事前ヒアリング日時＋2暦月」を迎えた待ち／済みの件数（GAS の②と同じ）。名前・ページID・日付は持たない。
 *
 * 区分（どの行も、どこか1つにだけ数える。足すと Notion の全行数になる）:
 *   在籍     … 採用・在籍＝入社済
 *   採用予定 … 仮入社だけ（2026-11-30 林さん）
 *   選考中   … 事前ヒアリング待ち・事前ヒアリング済み・見学待ち・面接予定・空き待ち・内定済み未契約
 *   終了     … 辞退・お断り・退職・自然辞退。入社前と内定済み契約完了は
 *             在籍・採用予定・選考中に数えない。新しい区分は出さないので、ここへ置く。
 *   空       … 採用・在籍が空
 *   未分類   … 上のどれでもない値（Notion に選択肢が増えたとき。画面に出して気づけるようにする）
 *
 * 店舗の決め方: 店舗 → 空なら希望店舗 → どちらも空（または希望店舗「その他」）なら「店舗未定」。
 * 表記ゆれは STORE_ALIAS でそろえる（Notion は書き換えない）。本通院は本通り院、群馬は高崎院にまとめる（群馬は 2026-11-29 林さん）。岡山新店は他の院にまとめない。
 *
 * 「内定済み未契約」について（2026-11-29 時点）:
 *   この値が入っているのは旧列「採用ステータス」だけで、新列「採用・在籍」には選択肢はあるが0件。
 *   そこで「採用・在籍＝内定済み未契約」か「採用ステータス＝内定済み未契約」のどちらかの人を数える
 *   （在籍・採用予定・選考中の人だけ。辞退・お断り・退職・自然辞退は数えない）。区分とは重なる別の数字。
 *   ★旧列「採用ステータス」を消す前に、この値を新列「採用・在籍」（または別の列）へ必ず移すこと。
 *     移さずに消すと、この数字が黙って0になる。docs/recruit-summary.md にも同じことを書いている。
 */

import nameStagesJson from "@/data/recruitNameStages.json";

export type RecruitCell = {
  /** Notion「店舗」。空なら "" */
  store: string;
  /** Notion「希望店舗」。空なら "" */
  hope: string;
  /** Notion「雇用形態」。空なら "" */
  employment: string;
  /** Notion「採用・在籍」。空なら "" */
  stage: string;
  /** Notion「採用ステータス」（旧列）。空なら "" */
  oldStatus: string;
  /** Notion「ダッシュボード対象」 */
  dashboardTarget: boolean;
  count: number;
};

/** 名前を出す人（NAME_STAGES の人だけ）。かな・日付は持たない */
export type RecruitPerson = {
  name: string;
  store: string;
  hope: string;
  employment: string;
  stage: string;
};

export type RecruitSnapshot = {
  /** 写しを作った時刻（ISO） */
  syncedAt: string;
  /** Notion から読んだ全行数 */
  rowCount: number;
  /** Notion のスキーマにある選択肢（件数0の選択肢も並べるため） */
  options: { stage: string[]; employment: string[]; store: string[] };
  cells: RecruitCell[];
  /** 名前（NAME_STAGES の人だけ）。古い写しには無い */
  people?: RecruitPerson[];
  /**
   * TimeRex登録後2か月・確認待ちの人数（②）。
   * 同期が事前ヒアリング日時から数える。写しには件数だけ（名前・ページID・日付は持たない）。
   * 古い写しには無い。
   */
  reviewPending?: number;
};

/** 名前を出す「採用・在籍」の値。sync スクリプトと同じファイルを読む（広げるときはファイル1つを直す） */
export const NAME_STAGES: readonly string[] = nameStagesJson.stages;

export type Group = "active" | "planned" | "selecting" | "ended" | "blank" | "unknown";

export const GROUP_LABEL: Record<Group, string> = {
  active: "在籍",
  planned: "採用予定",
  selecting: "選考中",
  ended: "終了",
  blank: "採用・在籍が空",
  unknown: "未分類",
};

export const STAGE_GROUP: Record<string, Group> = {
  入社済: "active",
  仮入社: "planned",
  // 在籍・採用予定・選考中に数えない。未分類にすると赤くなるので、終了へ置く（新しい区分は出さない）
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

export const NAITEI_MIKEIYAKU = "内定済み未契約";

export function groupOfStage(stage: string): Group {
  const s = stage.trim();
  if (!s) return "blank";
  return STAGE_GROUP[s] ?? "unknown";
}

export type EmpKind = "正社員" | "時短" | "日短" | "パート" | "未設定";

/** 雇用形態 → 区分。A/B は同じ区分。社員＝正社員＋時短＋日短 */
export function empKind(employment: string): EmpKind {
  const e = employment.trim();
  if (!e) return "未設定";
  if (e.startsWith("時短正社員")) return "時短";
  if (e.startsWith("日短正社員")) return "日短";
  if (e === "正社員") return "正社員";
  if (e === "パート") return "パート";
  return "未設定";
}

/** 区分に入らない雇用形態の値（あれば未設定に数えたうえで画面に出す） */
export function isKnownEmployment(employment: string): boolean {
  const e = employment.trim();
  return !e || e === "正社員" || e === "パート" || /^(時短|日短)正社員[AB]?$/.test(e);
}

/** 表記ゆれ（元データの店舗名 → 画面の店舗名）。Notion 側は直さない */
export const STORE_ALIAS: Record<string, string> = {
  本通院: "本通り院",
  群馬: "高崎院", // 2026-11-29 林さん「群馬は高崎院のこと。群馬の行は足さんと高崎院にまとめて」
};

/** 画面に出す店名。元データに残る旧名はここで新名に寄せる */
export function displayStoreName(name: string): string {
  return STORE_ALIAS[name] ?? name;
}

export const UNDECIDED = "店舗未定";

export function storeOf(cell: Pick<RecruitCell, "store" | "hope">): string {
  const raw = cell.store.trim() || (cell.hope.trim() === "その他" ? "" : cell.hope.trim());
  if (!raw) return UNDECIDED;
  return displayStoreName(raw);
}

export type EmpCount = { 社員: number; 正社員: number; 時短: number; 日短: number; パート: number; 未設定: number; total: number };

function emptyEmp(): EmpCount {
  return { 社員: 0, 正社員: 0, 時短: 0, 日短: 0, パート: 0, 未設定: 0, total: 0 };
}

function addEmp(e: EmpCount, kind: EmpKind, n: number): void {
  e[kind] += n;
  if (kind === "正社員" || kind === "時短" || kind === "日短") e.社員 += n;
  e.total += n;
}

export type StoreRow = {
  store: string;
  active: EmpCount;
  planned: EmpCount;
  selecting: number;
  /** 選考中の内訳（採用・在籍の値 → 件数） */
  selectingByStage: Record<string, number>;
  /** 採用予定の内訳（採用・在籍の値 → 件数） */
  plannedByStage: Record<string, number>;
  naitei: number;
  /** 終了・空・未分類（採用・在籍の値 → 件数。空は "" ） */
  other: Record<string, number>;
  /** 入社済のうち「ダッシュボード対象」が付いていない人数 */
  activeNotOnDashboard: number;
  /** この行に数えた全件（在籍＋採用予定＋選考中＋終了＋空＋未分類） */
  rowTotal: number;
};

export type RecruitSummary = {
  stores: StoreRow[];
  total: StoreRow;
  /** 区分ごとの全店件数。足すと rowCount */
  byGroup: Record<Group, number>;
  /** 採用・在籍の値ごとの件数（スキーマの選択肢は0件でも並べる。空は "" ） */
  byStage: { stage: string; count: number; group: Group }[];
  /** 雇用形態の値ごとの件数（スキーマの選択肢は0件でも並べる。空は "" ） */
  byEmployment: { employment: string; count: number }[];
  /** 内定済み未契約の内訳（区分 → 件数）。終了の人は数えないが参考に出す */
  naiteiByGroup: Record<Group, number>;
  /** 区分に入らない雇用形態の値 */
  unknownEmployment: string[];
  /** 全区分の合計（rowCount と一致するはず） */
  counted: number;
  rowCount: number;
  /** ダッシュボード対象の件数（入社済・退職の内訳） */
  dashboardTarget: { total: number; active: number; retired: number; other: number };
};

function emptyRow(store: string): StoreRow {
  return {
    store,
    active: emptyEmp(),
    planned: emptyEmp(),
    selecting: 0,
    selectingByStage: {},
    plannedByStage: {},
    naitei: 0,
    other: {},
    activeNotOnDashboard: 0,
    rowTotal: 0,
  };
}

function bump(map: Record<string, number>, key: string, n: number): void {
  map[key] = (map[key] ?? 0) + n;
}

function addCell(row: StoreRow, c: RecruitCell): void {
  const g = groupOfStage(c.stage);
  const kind = empKind(c.employment);
  const stage = c.stage.trim();
  row.rowTotal += c.count;
  if (g === "active") {
    addEmp(row.active, kind, c.count);
    if (!c.dashboardTarget) row.activeNotOnDashboard += c.count;
  } else if (g === "planned") {
    addEmp(row.planned, kind, c.count);
    bump(row.plannedByStage, stage, c.count);
  } else if (g === "selecting") {
    row.selecting += c.count;
    bump(row.selectingByStage, stage, c.count);
  } else {
    bump(row.other, stage, c.count);
  }
  if (isNaitei(c) && (g === "active" || g === "planned" || g === "selecting")) row.naitei += c.count;
}

export function isNaitei(c: Pick<RecruitCell, "stage" | "oldStatus">): boolean {
  return c.stage.trim() === NAITEI_MIKEIYAKU || c.oldStatus.trim() === NAITEI_MIKEIYAKU;
}

/**
 * 表示の並び: 店舗マスタの順 → それ以外（岡山新店など、名前順） → 店舗未定。
 * storeOrder は店舗マスタの名前。別名は STORE_ALIAS でそろえ、すでに行がある店は足さない。
 * マスタにあって cells が無い店は、在籍0・採用予定0の行にする（席数から理想と残りを出すため）。
 */
export function summarizeRecruit(snap: RecruitSnapshot, storeOrder: string[]): RecruitSummary {
  const rows = new Map<string, StoreRow>();
  const total = emptyRow("全店合計");
  const byGroup: Record<Group, number> = { active: 0, planned: 0, selecting: 0, ended: 0, blank: 0, unknown: 0 };
  const naiteiByGroup: Record<Group, number> = { active: 0, planned: 0, selecting: 0, ended: 0, blank: 0, unknown: 0 };
  const stageCount = new Map<string, number>();
  const empCount = new Map<string, number>();
  const unknownEmployment = new Set<string>();
  const dashboardTarget = { total: 0, active: 0, retired: 0, other: 0 };

  for (const opt of snap.options.stage) stageCount.set(opt, 0);
  for (const opt of snap.options.employment) empCount.set(opt, 0);

  for (const c of snap.cells) {
    if (!c.count) continue;
    const store = storeOf(c);
    if (!rows.has(store)) rows.set(store, emptyRow(store));
    addCell(rows.get(store)!, c);
    addCell(total, c);
    const g = groupOfStage(c.stage);
    byGroup[g] += c.count;
    if (isNaitei(c)) naiteiByGroup[g] += c.count;
    stageCount.set(c.stage.trim(), (stageCount.get(c.stage.trim()) ?? 0) + c.count);
    empCount.set(c.employment.trim(), (empCount.get(c.employment.trim()) ?? 0) + c.count);
    if (!isKnownEmployment(c.employment)) unknownEmployment.add(c.employment.trim());
    if (c.dashboardTarget) {
      dashboardTarget.total += c.count;
      if (g === "active") dashboardTarget.active += c.count;
      else if (c.stage.trim() === "退職") dashboardTarget.retired += c.count;
      else dashboardTarget.other += c.count;
    }
  }

  for (const name of storeOrder) {
    const store = storeOf({ store: name, hope: "" });
    if (store === UNDECIDED) continue;
    if (!rows.has(store)) rows.set(store, emptyRow(store));
  }

  const order = storeOrder.map((name) => storeOf({ store: name, hope: "" }));
  const rank = (s: string): number => {
    if (s === UNDECIDED) return 1e9;
    const i = order.indexOf(s);
    return i >= 0 ? i : 1e6;
  };
  const stores = [...rows.values()].sort((a, b) => rank(a.store) - rank(b.store) || a.store.localeCompare(b.store, "ja"));

  const counted = Object.values(byGroup).reduce((a, b) => a + b, 0);
  return {
    stores,
    total,
    byGroup,
    byStage: [...stageCount.entries()].map(([stage, count]) => ({ stage, count, group: groupOfStage(stage) })),
    byEmployment: [...empCount.entries()].map(([employment, count]) => ({ employment, count })),
    naiteiByGroup,
    unknownEmployment: [...unknownEmployment],
    counted,
    rowCount: snap.rowCount,
    dashboardTarget,
  };
}

/** 照合用の文字列。数字だけを "/" でつなぐ（名前は入らない） */
export function verifyKeys(row: StoreRow): { active: string; planned: string; selecting: string; naitei: string } {
  return {
    active: [row.active.社員, row.active.パート, row.active.未設定].join("/"),
    planned: [row.planned.社員, row.planned.パート, row.planned.未設定].join("/"),
    selecting: String(row.selecting),
    naitei: String(row.naitei),
  };
}

/**
 * 店舗ごとの名前一覧（NAME_STAGES の人だけ。写しに別の区分の人が混ざっていても出さない）。
 * 店舗の決め方は件数と同じ storeOf。並びは 雇用形態の区分 → 名前。
 */
export function peopleByStore(snap: RecruitSnapshot): Map<string, RecruitPerson[]> {
  const out = new Map<string, RecruitPerson[]>();
  const empOrder: EmpKind[] = ["正社員", "時短", "日短", "パート", "未設定"];
  for (const p of snap.people ?? []) {
    if (!NAME_STAGES.includes(p.stage.trim()) || !p.name.trim()) continue;
    const store = storeOf(p);
    if (!out.has(store)) out.set(store, []);
    out.get(store)!.push(p);
  }
  out.forEach((list) =>
    list.sort(
      (a, b) =>
        empOrder.indexOf(empKind(a.employment)) - empOrder.indexOf(empKind(b.employment)) ||
        a.name.localeCompare(b.name, "ja"),
    ),
  );
  return out;
}

/**
 * 名前の人数と件数（同じ採用・在籍の値）の差。0 でなければ写しが壊れている（画面に出して気づけるようにする）。
 * 古い写し（people が無い）は null。
 */
export function peopleMismatch(snap: RecruitSnapshot): number | null {
  if (!snap.people) return null;
  const cells = snap.cells.filter((c) => NAME_STAGES.includes(c.stage.trim())).reduce((a, c) => a + c.count, 0);
  const named = snap.people.filter((p) => NAME_STAGES.includes(p.stage.trim()) && p.name.trim()).length;
  return named - cells;
}
