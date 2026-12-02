/**
 * 採用画面（/recruit）の照合。画面の集計（client/src/lib/recruitSummary.ts）は使わず、
 * Notion の行から別に数え直す。比べるのは件数だけ。名前の列は読まない。
 *
 * R1 在籍: 店舗ごと＋全店の「社員/パート/未設定」。完全一致。
 * R2 採用予定: 仮入社だけ。同じ形。完全一致。
 * R3 選考中: 店舗ごと＋全店の人数。完全一致。
 * R4 内定済み未契約: 店舗ごと＋全店の人数。完全一致。
 * R5 終了など: 「終了/空/未分類」の件数と、採用・在籍の値ごとの件数（スキーマの選択肢は0件も）。完全一致。
 * R6 全件: Notion の行数＝画面の行数＝画面の区分の合計。
 * R7 ダッシュボード対象との差: 入社済でダッシュボード対象が付いていない人数。完全一致。
 * R8 席数: 店舗ごと＋全店合計（席がある店だけ足す。空は none）。完全一致。
 * R9 理想（社員/パート）と出どころ（manual/auto/unset）: 手入力があればその値、空なら席数×係数を切り上げ。完全一致。
 * R10 残り枠（社員/パート）: 理想−在籍−採用予定。未設定の雇用形態は引かない。マイナスは 0。全店合計は足りない分（プラス）だけを足す。未設定は none。完全一致。
 * 店舗マスタにある店は、スタッフが0人でも行を出す（在籍0・採用予定0。理想は席数×係数。残りは理想−在籍−採用予定）。店舗マスタは呼び出し元が渡す（Notion の店舗一覧）。画面の写しは読まない。
 * R11 TimeRex登録後2か月・確認待ち: 事前ヒアリング日時＋2暦月を迎えた待ち／済みの人数。完全一致。名前・ページIDは見ない。
 *
 * R8〜R10 の計算は、このファイル内で行う（画面の集計コードは使わない）。
 * 係数は client/src/data/recruitHeadcount.json。席数・理想の手入力は店舗マスタ（Notion の写し）。
 *
 * 画面は30分おきの写しなので、写しのあとに Notion が変わると次の写しまで不一致になる（その場合は次の照合で戻る）。
 */

import { countHearingReviewPending, tokyoYmd } from "../lib/hearingReviewPending";

export type RecruitRow = {
  store: string;
  hope: string;
  employment: string;
  stage: string;
  oldStatus: string;
  dashboardTarget: boolean;
  /** Notion「事前ヒアリング日時」。確認待ちの件数のためにだけ使う。結果には出さない */
  hearingAt?: string | null;
};

export type RecruitSource = { rows: RecruitRow[]; stageOptions: string[] };

export type RecruitScreen = {
  rows: string;
  counted: string;
  ended: string;
  stages: string;
  gap: string;
  /** 店舗 → 在籍・採用予定・選考中・内定未契約 と、席数・理想・残り（無い写しでは席などは空）。全店合計は "全店合計" */
  stores: Record<string, {
    active: string;
    planned: string;
    selecting: string;
    naitei: string;
    seats?: string;
    ideal?: string;
    idealSource?: string;
    remaining?: string;
  }>;
  /** TimeRex登録後2か月・確認待ちの人数 */
  reviewPending: string;
};

/** 照合用の店舗マスタ（席数・理想）。画面の集計コードは使わない */
export type RecruitMasterRow = {
  name: string;
  seats: number | null;
  idealStaff: number | null;
  idealPart: number | null;
};

export type HeadcountRates = { 社員: number; パート: number };


const ACTIVE = ["入社済"];
const PLANNED = ["仮入社"];
const SELECTING = ["事前ヒアリング待ち", "事前ヒアリング済み", "見学待ち", "面接予定", "空き待ち", "内定済み未契約"];
// 入社前・内定済み契約完了は在籍・採用予定・選考中に数えない。画面と同じく終了へ置く（新しい区分は作らない）
const ENDED = ["辞退", "お断り", "退職", "自然辞退", "入社前", "内定済み契約完了"];
/** 画面の STORE_ALIAS と同じ（照合は画面コードを使わないので、ここにも持つ） */
const RENAME: Record<string, string> = { 本通院: "本通り院", 群馬: "高崎院" };

export function storeKey(r: RecruitRow): string {
  const hope = r.hope === "その他" ? "" : r.hope;
  const raw = r.store || hope;
  return raw ? (RENAME[raw] ?? raw) : "店舗未定";
}

function masterStoreName(name: string): string {
  const raw = name.trim();
  return raw ? (RENAME[raw] ?? raw) : "店舗未定";
}

const ZERO_COUNTS = { active: "0/0/0", planned: "0/0/0", selecting: "0", naitei: "0" };

/** 店舗マスタにあって、まだ行が無い店を在籍0・採用予定0で足す。別名は RENAME。画面のコードは使わない */
function addAbsentMasterStores(stores: RecruitScreen["stores"], master: RecruitMasterRow[]): void {
  let added = false;
  for (const row of master) {
    const name = masterStoreName(row.name);
    if (name === "店舗未定" || name === "全店合計") continue;
    if (stores[name]) continue;
    stores[name] = { ...ZERO_COUNTS };
    added = true;
  }
  if (added && !stores["全店合計"]) stores["全店合計"] = { ...ZERO_COUNTS };
}

export function kind(employment: string): 0 | 1 | 2 {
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
  reviewPending: string;
};

function autoIdeal(seats: number, rate: number): number {
  return Math.ceil(seats * rate);
}

function resolveIdeal(manual: number | null, seats: number | null, rate: number): { value: number | null; source: "manual" | "auto" | "unset" } {
  if (manual !== null) return { value: manual, source: "manual" };
  if (seats !== null) return { value: autoIdeal(seats, rate), source: "auto" };
  return { value: null, source: "unset" };
}

function slotKey(n: number | null): string {
  return n === null ? "none" : String(n);
}

/** 店舗ごとの席・理想・残り。残りはマイナスを 0 にする。全店合計の残りは足りない分だけを足す。この計算は画面側の関数を使わない */
export function expectedSlots(
  stores: RecruitExpected["stores"],
  master: RecruitMasterRow[] | null | undefined,
  rates: HeadcountRates | null | undefined,
): Record<string, { seats: string; ideal: string; idealSource: string; remaining: string }> {
  const out: Record<string, { seats: string; ideal: string; idealSource: string; remaining: string }> = {};
  if (!master || !rates) return out;
  const by = new Map(master.map((s) => [masterStoreName(s.name), s]));
  const parse = (s: string) => s.split("/").map((x) => Number(x) || 0);
  let sumSeats: number | null = null;
  let sumIdealS: number | null = null;
  let sumIdealP: number | null = null;
  let sumRemS: number | null = null;
  let sumRemP: number | null = null;
  let srcS: "manual" | "auto" | "unset" = "unset";
  let srcP: "manual" | "auto" | "unset" = "unset";
  const bumpSrc = (cur: typeof srcS, next: typeof srcS): typeof srcS => {
    if (cur === "unset") return next;
    if (next === "unset") return cur;
    if (cur === next) return cur;
    return "manual";
  };
  const add = (acc: number | null, n: number | null) => (n === null ? acc : (acc ?? 0) + n);
  for (const name of Object.keys(stores)) {
    if (name === "全店合計") continue;
    const m = by.get(name);
    const staff = resolveIdeal(m?.idealStaff ?? null, m?.seats ?? null, rates.社員);
    const part = resolveIdeal(m?.idealPart ?? null, m?.seats ?? null, rates.パート);
    const [aS, aP] = parse(stores[name].active);
    const [pS, pP] = parse(stores[name].planned);
    const rawS = staff.value === null ? null : staff.value - aS - pS;
    const rawP = part.value === null ? null : part.value - aP - pP;
    const remS = rawS === null ? null : Math.max(0, rawS);
    const remP = rawP === null ? null : Math.max(0, rawP);
    out[name] = {
      seats: slotKey(m?.seats ?? null),
      ideal: `${slotKey(staff.value)}/${slotKey(part.value)}`,
      idealSource: `${staff.source}/${part.source}`,
      remaining: `${slotKey(remS)}/${slotKey(remP)}`,
    };
    sumSeats = add(sumSeats, m?.seats ?? null);
    sumIdealS = add(sumIdealS, staff.value);
    sumIdealP = add(sumIdealP, part.value);
    sumRemS = add(sumRemS, remS);
    sumRemP = add(sumRemP, remP);
    srcS = bumpSrc(srcS, staff.source);
    srcP = bumpSrc(srcP, part.source);
  }
  out["全店合計"] = {
    seats: slotKey(sumSeats),
    ideal: `${slotKey(sumIdealS)}/${slotKey(sumIdealP)}`,
    idealSource: `${srcS}/${srcP}`,
    remaining: `${slotKey(sumRemS)}/${slotKey(sumRemP)}`,
  };
  return out;
}

export function expectedRecruit(
  src: RecruitSource,
  todayYmd: string = tokyoYmd(),
  master?: RecruitMasterRow[] | null,
): RecruitExpected {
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
  if (master) addAbsentMasterStores(stores, master);
  return {
    rows: String(src.rows.length),
    ended: [ended, blank, unknown].join("/"),
    stages: [...stageCount.entries()].map(([s, n]) => `${s || "空"}:${n}`).sort().join(","),
    gap: String(gap),
    stores,
    reviewPending: String(countHearingReviewPending(src.rows, todayYmd)),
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

function mapSlot(exp: Record<string, { seats: string; ideal: string; idealSource: string; remaining: string }>, scr: RecruitScreen, field: "seats" | "ideal" | "idealSource" | "remaining"): Status {
  const keys = new Set([...Object.keys(exp), ...Object.keys(scr.stores)]);
  if (keys.size === 0) return "nodata";
  for (const k of keys) {
    if ((exp[k]?.[field] ?? "") !== (scr.stores[k]?.[field] ?? "")) return "mismatch";
  }
  return "match";
}

export function evaluateRecruit(
  src: RecruitSource | null,
  scr: RecruitScreen | null,
  master?: RecruitMasterRow[] | null,
  rates?: HeadcountRates | null,
  todayYmd: string = tokyoYmd(),
): { id: string; status: Status }[] {
  const ids = ["R1", "R2", "R3", "R4", "R5", "R6", "R7", "R8", "R9", "R10", "R11"];
  if (!src || !scr) return ids.map((id) => ({ id, status: "nodata" as const }));
  const exp = expectedRecruit(src, todayYmd, master);
  const slots = expectedSlots(exp.stores, master, rates);
  const haveSlots = Boolean(master && rates);
  const screenStages = scr.stages.split(",").filter(Boolean).sort().join(",");
  const r9 = !haveSlots ? "nodata" : (mapSlot(slots, scr, "ideal") === "match" && mapSlot(slots, scr, "idealSource") === "match" ? "match" : "mismatch");
  return [
    { id: "R1", status: mapStatus(exp, scr, "active") },
    { id: "R2", status: mapStatus(exp, scr, "planned") },
    { id: "R3", status: mapStatus(exp, scr, "selecting") },
    { id: "R4", status: mapStatus(exp, scr, "naitei") },
    { id: "R5", status: exp.ended === scr.ended && exp.stages === screenStages ? "match" : "mismatch" },
    { id: "R6", status: exp.rows === scr.rows && scr.rows === scr.counted ? "match" : "mismatch" },
    { id: "R7", status: exp.gap === scr.gap ? "match" : "mismatch" },
    { id: "R8", status: haveSlots ? mapSlot(slots, scr, "seats") : "nodata" },
    { id: "R9", status: r9 },
    { id: "R10", status: haveSlots ? mapSlot(slots, scr, "remaining") : "nodata" },
    { id: "R11", status: exp.reviewPending === scr.reviewPending ? "match" : "mismatch" },
  ];
}
