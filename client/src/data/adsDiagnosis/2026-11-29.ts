/**
 * 集客広告 店舗診断のスナップショット（2026-11-29）。
 * 次回は同じ形のファイルを足し、index.ts の CURRENT を差し替える（最新日付の自動選択はない）。
 *
 * 期間：広告・LINE登録・新規来店は 2026-10-30〜2026-11-28（実行日の前日までの30日）。
 * 予約枠は 2026-11-29〜2026-12-12（実行日から14日）。
 *
 * 広告費・リードは meta_adsets_20261030-20261128.csv（2026-11-29 10:40 JST、
 * アカウント グランフュージョン1546811782844907、キャンペーン名に「集客」で絞り込み）。
 * 消化0の3件は除外。「ボーテ/集客/リード」¥29,284 は院に当たらないため除外。
 * 残りの14行の合計 ¥584,525・リード 2,917 は、院別合算と一致する。
 *
 * LINE登録は lmessage（区分＝集客、所定のタグID）の 11/28末 − 10/29末。
 * テスト用タグ（9999999番台）は除外。抜け日は差に使っていない。
 * 登録単価は偶数丸め。院の登録率は小数第1位（第2位を四捨五入）。全店の登録率は整数（第1位を四捨五入）。
 *
 * 新規来店は daily_new の 10/30〜11/28 合計。春日は 11/9 から（開店前の日は含まない）。
 * 本通は行なしなので null（開店前。画面は「開店前（開店日2026-12-21）／—」と出す）。
 *
 * 空き枠は hpb_slots.csv（2026-11-29 08:40 取得）。CSVの date_range「12/29〜1/12」は誤記で、
 * 中身の期間は 11/29〜12/12。本通はホットペッパー未掲載。
 *
 * LP 95%は clarity_lp95.csv（2026-11-29 08:46、Clarity「モネ集客総合」スマホ過去30日）。
 *
 * CTR と CPM は、今回の Meta CSV に無く、スクショもクリック列が見切れているため null。
 * 画面は null を「確認中」と出す。判定と合計には混ぜない。
 *
 * 確認中の項目は判定と合計に混ぜない。
 */

export type DiagnosisGrade = "A" | "B" | "C";

export interface DiagnosisSource {
  id: string;
  label: string;
  fetchedAt: string;
}

export interface DiagnosisStore {
  name: string;
  grade: DiagnosisGrade;
  /** 最初の画面に出す1行 */
  action: string;
  /** 前回からの変化。記録が無い院は null */
  history: string | null;
  spendYen: number;
  leads: number;
  lineReg: number;
  /** 30日の登録率（%）。無いときは null */
  regRatePct: number | null;
  /** 診断メモ上の登録率の書き方。30日と違うときだけ */
  regRateNote: string | null;
  costPerRegYen: number;
  /** 未取得は null。画面は「確認中」 */
  ctrPct: number | null;
  /** 未取得は null。画面は「確認中」 */
  cpmYen: number | null;
  /** 2週間のカット空き。未掲載・未取得は null */
  slotsCut: number | null;
  slotsColor: number | null;
  slotsNote: string | null;
  newVisits: number | null;
  /** LPの95%到達率（%）。取れていないときは null */
  lpReachPct: number | null;
  lpNote: string;
}

export interface AdsDiagnosisSnapshot {
  id: string;
  periodAds: string;
  periodSlots: string;
  sources: DiagnosisSource[];
  totals: {
    spendYen: number;
    leads: number;
    lineReg: number;
    costPerRegYen: number;
    regRatePct: number;
  };
  rules: string[];
  pending: string[];
  missing: string[];
  stores: DiagnosisStore[];
}

const sources: DiagnosisSource[] = [
  { id: "meta", label: "Meta広告（グランフュージョン）", fetchedAt: "2026-11-29 10:40" },
  { id: "line", label: "Lメッセージ（区分＝集客）", fetchedAt: "2026-11-29 10:24" },
  { id: "visits", label: "新規来店（サロンボード）", fetchedAt: "2026-11-29 10:24" },
  { id: "slots", label: "ホットペッパー掲載の空き枠", fetchedAt: "2026-11-29 08:40" },
  { id: "lp", label: "LP Clarity「モネ集客総合」スマホ過去30日", fetchedAt: "2026-11-29 08:46" },
];

export const ADS_DIAGNOSIS_20261129: AdsDiagnosisSnapshot = {
  id: "2026-11-29",
  periodAds: "2026-10-30〜2026-11-28",
  periodSlots: "2026-11-29〜2026-12-12",
  sources,
  totals: {
    spendYen: 584525,
    leads: 2917,
    lineReg: 1034,
    costPerRegYen: 565,
    regRatePct: 35,
  },
  rules: [
    "LINE登録単価が¥600以下なら C（問題なし）",
    "¥600超、かつ2週間のカット空きが5枠以下なら A（予約枠不足。広告より先に枠を増やす）",
    "¥600超、かつ枠があるなら B（広告とLPを見直す）。登録率の目標は35%。LPは95%地点まで読んだ人が40%以上で合格",
    "訴求「眠れる美容室」「五感を満たす唯一無二の美容室」は変えない。クリエイティブ疲れは動画の差し替えだけで対応",
  ],
  pending: [
    "高槻・姪浜のLINEタグとボタンの飛び先",
    "クリックが全クリックかリンククリックか、リードがLINEボタン押下か",
    "福島の配信エリア・ターゲット",
    "姪浜の11/24〜26の登録増分0の原因（11/27以降は再開）",
    "福島の差し替えルール（最初の7日を基準に15%下がったら差し替え）は提案で、未承認",
    "CTRとCPM（2026-11-29のMeta取得は費用とリードのみ。スクショはインプレッションまででクリック列が見切れている）",
  ],
  missing: [
    "動画ごとの数字",
  ],
  stores: [
    {
      name: "堀江",
      grade: "A",
      action: "予約枠を増やす",
      history: null,
      spendYen: 44612,
      leads: 141,
      lineReg: 51,
      regRatePct: 36.2,
      regRateNote: null,
      costPerRegYen: 875,
      ctrPct: null,
      cpmYen: null,
      slotsCut: 4,
      slotsColor: 0,
      slotsNote: null,
      newVisits: 47,
      lpReachPct: 26.47,
      lpNote: "参考",
    },
    {
      name: "堀江2nd",
      grade: "A",
      action: "予約枠を増やす",
      history: null,
      spendYen: 29380,
      leads: 73,
      lineReg: 27,
      regRatePct: 37.0,
      regRateNote: null,
      costPerRegYen: 1088,
      ctrPct: null,
      cpmYen: null,
      slotsCut: 2,
      slotsColor: 0,
      slotsNote: null,
      newVisits: 4,
      lpReachPct: 23.13,
      lpNote: "参考",
    },
    {
      name: "楽々園",
      grade: "A",
      action: "予約枠を増やす",
      history: null,
      spendYen: 44069,
      leads: 170,
      lineReg: 62,
      regRatePct: 36.5,
      regRateNote: null,
      costPerRegYen: 711,
      ctrPct: null,
      cpmYen: null,
      slotsCut: 2,
      slotsColor: 0,
      slotsNote: null,
      newVisits: 23,
      lpReachPct: 21.23,
      lpNote: "参考",
    },
    {
      name: "福島",
      grade: "B",
      action: "LPを見直す（登録率31.9%）",
      history: null,
      spendYen: 88722,
      leads: 279,
      lineReg: 89,
      regRatePct: 31.9,
      regRateNote: null,
      costPerRegYen: 997,
      ctrPct: null,
      cpmYen: null,
      slotsCut: 39,
      slotsColor: 2,
      slotsNote: null,
      newVisits: 57,
      lpReachPct: 22.06,
      lpNote: "不合格",
    },
    {
      name: "高槻",
      grade: "B",
      action: "LPを見直す（登録率28.6%で最低）",
      history: null,
      spendYen: 44389,
      leads: 231,
      lineReg: 66,
      regRatePct: 28.6,
      regRateNote: null,
      costPerRegYen: 673,
      ctrPct: null,
      cpmYen: null,
      slotsCut: 30,
      slotsColor: 5,
      slotsNote: null,
      newVisits: 51,
      lpReachPct: 33.33,
      lpNote: "不合格",
    },
    {
      name: "姪浜",
      grade: "B",
      action: "LPを見直す（登録率29.2%）",
      history: null,
      spendYen: 50029,
      leads: 243,
      lineReg: 71,
      regRatePct: 29.2,
      regRateNote: null,
      costPerRegYen: 705,
      ctrPct: null,
      cpmYen: null,
      slotsCut: 9,
      slotsColor: 1,
      slotsNote: null,
      newVisits: 21,
      lpReachPct: 30.25,
      lpNote: "不合格",
    },
    {
      name: "土橋",
      grade: "B",
      action: "LPを見直す（登録率36.9%は目標以上、LP 25.75%）",
      history: null,
      spendYen: 44598,
      leads: 160,
      lineReg: 59,
      regRatePct: 36.9,
      regRateNote: null,
      costPerRegYen: 756,
      ctrPct: null,
      cpmYen: null,
      slotsCut: 61,
      slotsColor: 20,
      slotsNote: null,
      newVisits: 55,
      lpReachPct: 25.75,
      lpNote: "不合格",
    },
    {
      name: "春日",
      grade: "C",
      action: "問題なし",
      history: null,
      spendYen: 78785,
      leads: 603,
      lineReg: 211,
      regRatePct: 35.0,
      regRateNote: null,
      costPerRegYen: 373,
      ctrPct: null,
      cpmYen: null,
      slotsCut: 115,
      slotsColor: 75,
      slotsNote: null,
      // daily_new は 11/9 から 16 行、合計 92。注記は画面側で「11/9から集計（開店前の日は含まない）」
      newVisits: 92,
      lpReachPct: 38.11,
      lpNote: "参考",
    },
    {
      name: "岡本",
      grade: "C",
      action: "問題なし",
      history: null,
      spendYen: 59613,
      leads: 335,
      lineReg: 131,
      regRatePct: 39.1,
      regRateNote: null,
      costPerRegYen: 455,
      ctrPct: null,
      cpmYen: null,
      slotsCut: 38,
      slotsColor: 20,
      slotsNote: null,
      newVisits: 92,
      lpReachPct: 29.64,
      lpNote: "参考",
    },
    {
      name: "本通",
      grade: "C",
      action: "問題なし",
      history: null,
      spendYen: 58248,
      leads: 431,
      lineReg: 176,
      regRatePct: 40.8,
      regRateNote: null,
      costPerRegYen: 331,
      ctrPct: null,
      cpmYen: null,
      slotsCut: null,
      slotsColor: null,
      slotsNote: "ホットペッパー未掲載",
      newVisits: null,
      lpReachPct: 41.95,
      lpNote: "参考",
    },
    {
      name: "下伊福",
      grade: "C",
      action: "問題なし",
      history: null,
      spendYen: 42080,
      leads: 251,
      lineReg: 91,
      regRatePct: 36.3,
      regRateNote: null,
      costPerRegYen: 462,
      ctrPct: null,
      cpmYen: null,
      slotsCut: 63,
      slotsColor: 14,
      slotsNote: null,
      newVisits: 53,
      lpReachPct: 27.32,
      lpNote: "参考",
    },
  ],
};
