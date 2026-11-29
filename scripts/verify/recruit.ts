/**
 * 採用画面（/recruit）の照合。画面の集計（client/src/lib/recruitSummary.ts）は使わず、
 * Notion の行から別に数え直す。比べるのは件数だけ。名前の列は読まない。
 *
 * R1 在籍: 店舗ごと＋全店の「社員/パート/未設定」。完全一致。
 * R2 採用予定: 同じ形。完全一致。
 * R3 選考中: 店舗ごと＋全店の人数。完全一致。
 * R4 内定済み未契約: 店舗ごと＋全店の人数。完全一致。
 * R5 終了など: 「終了/空/未分類」の件数と、採用・在籍の値ごとの件数（スキーマの選択肢は0件も）。完全一致。
 * R6 全件: Notion の行数＝画面の行数＝画面の区分の合計。
 * R7 ダッシュボード対象との差: 入社済でダッシュボード対象が付いていない人数。完全一致。
 *
 * 画面は30分おきの写しなので、写しのあとに Notion が変わると次の写しまで不一致になる（その場合は次の照合で戻る）。
 */

export type RecruitRow = {
  store: string;
  hope: string;
  employment: string;
  stage: string;
  oldStatus: string;
  dashboardTarget: boolean;
};

export type RecruitSource = { rows: RecruitRow[]; stageOptions: string[] };

export type RecruitScreen = {
  rows: string;
  counted: string;
  ended: string;
  stages: string;
  gap: string;
  /** 店舗 → [在籍, 採用予定, 選考中, 内定未契約]。全店合計は "全店合計" */
  stores: Record<string, { active: string; planned: string; selecting: string; naitei: string }>;
};

const ACTIVE = ["入社済"];
const PLANNED = ["入社前", "仮入社", "内定済み契約完了"];
const SELECTING = ["事前ヒアリング待ち", "事前ヒアリング済み", "見学待ち", "面接予定", "空き待ち", "内定済み未契約"];
const ENDED = ["辞退", "お断り", "退職", "自然辞退"];
const RENAME: Record<string, string> = { 本通り院: "本通院" };

function storeKey(r: RecruitRow): string {
  const hope = r.hope === "その他" ? "" : r.hope;
  const raw = r.store || hope;
  return raw ? (RENAME[raw] ?? raw) : "店舗未定";
}

function kind(employment: string): 0 | 1 | 2 {
  if (employment === "パート") return 1;
  if (/^(正社員|時短正社員[AB]?|日短正社員[AB]?)$/.test(employment)) return 0;
  return 2;
}

export type RecruitExpected = {
  rows: string;
  ended: string;
  stages: string;
  gap: string;
  stores: RecruitScreen["stores"];
};

export function expectedRecruit(src: RecruitSource): RecruitExpected {
  const acc = new Map<string, { a: number[]; p: number[]; s: number; n: number }>();
  const get = (k: string) => {
    if (!acc.has(k)) acc.set(k, { a: [0, 0, 0], p: [0, 0, 0], s: 0, n: 0 });
    return acc.get(k)!;
  };
  let ended = 0;
  let blank = 0;
  let unknown = 0;
  let gap = 0;
  const stageCount = new Map<string, number>(src.stageOptions.map((o) => [o, 0]));
  for (const r of src.rows) {
    stageCount.set(r.stage, (stageCount.get(r.stage) ?? 0) + 1);
    const keys = [storeKey(r), "全店合計"];
    const current = ACTIVE.includes(r.stage) || PLANNED.includes(r.stage) || SELECTING.includes(r.stage);
    const naitei = current && (r.stage === "内定済み未契約" || r.oldStatus === "内定済み未契約");
    // 店舗の行は、何かの数字が出る区分に限らず作られる（画面は全区分で店舗の行を作る）
    for (const k of keys) {
      const g = get(k);
      if (ACTIVE.includes(r.stage)) g.a[kind(r.employment)] += 1;
      else if (PLANNED.includes(r.stage)) g.p[kind(r.employment)] += 1;
      else if (SELECTING.includes(r.stage)) g.s += 1;
      if (naitei) g.n += 1;
    }
    if (ACTIVE.includes(r.stage) && !r.dashboardTarget) gap += 1;
    if (!current) {
      if (ENDED.includes(r.stage)) ended += 1;
      else if (!r.stage) blank += 1;
      else unknown += 1;
    }
  }
  const stores: RecruitScreen["stores"] = {};
  for (const [k, g] of acc) {
    stores[k] = { active: g.a.join("/"), planned: g.p.join("/"), selecting: String(g.s), naitei: String(g.n) };
  }
  return {
    rows: String(src.rows.length),
    ended: [ended, blank, unknown].join("/"),
    stages: [...stageCount.entries()].map(([s, n]) => `${s || "空"}:${n}`).sort().join(","),
    gap: String(gap),
    stores,
  };
}

type Status = "match" | "mismatch" | "nodata";

function mapStatus(exp: RecruitExpected, scr: RecruitScreen, field: "active" | "planned" | "selecting" | "naitei"): Status {
  const keys = new Set([...Object.keys(exp.stores), ...Object.keys(scr.stores)]);
  if (keys.size === 0) return "nodata";
  for (const k of keys) {
    if (exp.stores[k]?.[field] !== scr.stores[k]?.[field]) return "mismatch";
  }
  return "match";
}

export function evaluateRecruit(src: RecruitSource | null, scr: RecruitScreen | null): { id: string; status: Status }[] {
  const ids = ["R1", "R2", "R3", "R4", "R5", "R6", "R7"];
  if (!src || !scr) return ids.map((id) => ({ id, status: "nodata" as const }));
  const exp = expectedRecruit(src);
  const screenStages = scr.stages.split(",").filter(Boolean).sort().join(",");
  return [
    { id: "R1", status: mapStatus(exp, scr, "active") },
    { id: "R2", status: mapStatus(exp, scr, "planned") },
    { id: "R3", status: mapStatus(exp, scr, "selecting") },
    { id: "R4", status: mapStatus(exp, scr, "naitei") },
    { id: "R5", status: exp.ended === scr.ended && exp.stages === screenStages ? "match" : "mismatch" },
    { id: "R6", status: exp.rows === scr.rows && scr.rows === scr.counted ? "match" : "mismatch" },
    { id: "R7", status: exp.gap === scr.gap ? "match" : "mismatch" },
  ];
}
