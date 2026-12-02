/**
 * 採用の店の窓から、席数・理想社員・理想パートを Notion の店舗一覧へ送る。
 * 受け口の URL は data/idealSync.json。空のあいだは送らない（画面は準備中）。
 * 担当者名は呼び出しの引数だけ。localStorage にも、このファイルにも、記録にも置かない。
 * 送る本文は action / store / editor / before / after だけ。理想を自動に戻す値は null。席数・理想は 0〜99 の整数か null。
 */
import config from "@/data/idealSync.json";

export const IDEAL_FIELDS = ["seats", "idealStaff", "idealPart"] as const;
export type IdealField = (typeof IDEAL_FIELDS)[number];
export type IdealValues = Record<IdealField, number | null>;

export const IDEAL_RESULTS = ["saved", "unchanged", "conflict", "bad_request", "rate_limited", "busy", "error"] as const;
export type IdealResult = (typeof IDEAL_RESULTS)[number];

export const IDEAL_PREP_MESSAGE = "画面からの変更は準備中です（今は Notion の店舗一覧で変えてください）";
export const IDEAL_SAVE_NOTE = "保存すると Notion の店舗一覧が変わります。画面への反映は数分後です。";
export const IDEAL_SAVE_OK = "保存しました";
export const IDEAL_SAVE_FAIL = "保存できませんでした";
export const IDEAL_RANGE_MESSAGE = "0から99の整数にしてください";
export const IDEAL_UNCHANGED_MESSAGE = "変わった列はありません";
export const IDEAL_EDITOR_MESSAGE = "担当者名を確認してください";
export const IDEAL_CONFLICT_MESSAGE = "別の保存と重なりました。開き直してください";
export const IDEAL_RATE_MESSAGE = "少し待ってからもう一度保存してください";
export const IDEAL_BUSY_MESSAGE = "いま処理中です。少し待ってからもう一度保存してください";

const RESULT_MESSAGE: Record<IdealResult, string> = {
  saved: IDEAL_SAVE_OK,
  unchanged: IDEAL_UNCHANGED_MESSAGE,
  conflict: IDEAL_CONFLICT_MESSAGE,
  bad_request: IDEAL_EDITOR_MESSAGE,
  rate_limited: IDEAL_RATE_MESSAGE,
  busy: IDEAL_BUSY_MESSAGE,
  error: IDEAL_SAVE_FAIL,
};

export function idealSyncUrl(url: string = config.url): string {
  return typeof url === "string" ? url.trim() : "";
}

export function idealSyncReady(url: string = idealSyncUrl()): boolean {
  return url.length > 0;
}

/** 空欄は null（自動・未設定）。0〜99 の整数だけ通す。 */
export function parseIdealInput(raw: string): number | null | "invalid" {
  const text = raw.trim();
  if (text === "") return null;
  if (!/^\d{1,2}$/.test(text)) return "invalid";
  const n = Number(text);
  if (!Number.isInteger(n) || n < 0 || n > 99) return "invalid";
  return n;
}

/** 前後の空白を除いて 1〜20 文字。制御文字なし。先頭が = + - @ でない。 */
export function parseEditorName(raw: string): string | "invalid" {
  const text = raw.trim();
  if (text.length < 1 || text.length > 20) return "invalid";
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    if (code <= 0x1f || code === 0x7f) return "invalid";
  }
  if (/^[=+\-@]/.test(text)) return "invalid";
  return text;
}

/** 変わった列だけ。自動へ戻す列は null のまま残す。 */
export function changedColumns(before: IdealValues, after: IdealValues): Partial<IdealValues> {
  const out: Partial<IdealValues> = {};
  for (const key of IDEAL_FIELDS) {
    if (before[key] !== after[key]) out[key] = after[key];
  }
  return out;
}

/** 席数・理想の3列だけ。余分な項目は落とす。 */
export function idealSnapshot(values: IdealValues): IdealValues {
  return {
    seats: values.seats,
    idealStaff: values.idealStaff,
    idealPart: values.idealPart,
  };
}

export function sameIdeal(a: IdealValues, b: IdealValues): boolean {
  const left = idealSnapshot(a);
  const right = idealSnapshot(b);
  return IDEAL_FIELDS.every((key) => left[key] === right[key]);
}

export type IdealPostResult = { ok: boolean; message: string };

function resultOf(text: string): IdealResult {
  try {
    const json = JSON.parse(text) as { result?: unknown };
    if (typeof json.result === "string" && (IDEAL_RESULTS as readonly string[]).includes(json.result)) {
      return json.result as IdealResult;
    }
  } catch {
    /* 本文は画面に出さない */
  }
  return "error";
}

/**
 * 本文は text/plain の JSON。トップの項目は action / store / editor / before / after だけ。
 * 応答本文は result 以外を見ない。担当者名も数字も、戻り値の文言には混ぜない。
 */
export async function postIdealChange(args: {
  url: string;
  store: string;
  editor: string;
  before: IdealValues;
  after: IdealValues;
  fetchImpl?: typeof fetch;
}): Promise<IdealPostResult> {
  const url = args.url.trim();
  if (!url) return { ok: false, message: IDEAL_PREP_MESSAGE };
  const editor = parseEditorName(args.editor);
  if (editor === "invalid") return { ok: false, message: IDEAL_EDITOR_MESSAGE };
  const before = idealSnapshot(args.before);
  const after = idealSnapshot(args.after);
  for (const value of Object.values(after)) {
    if (value !== null && (!Number.isInteger(value) || value < 0 || value > 99)) {
      return { ok: false, message: IDEAL_RANGE_MESSAGE };
    }
  }
  if (sameIdeal(before, after)) return { ok: true, message: IDEAL_UNCHANGED_MESSAGE };
  const fetchImpl = args.fetchImpl ?? fetch;
  try {
    const res = await fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify({ action: "saveIdeal", store: args.store, editor, before, after }),
    });
    const text = await res.text().catch(() => "");
    const code = res.ok ? resultOf(text) : "error";
    return { ok: code === "saved" || code === "unchanged", message: RESULT_MESSAGE[code] };
  } catch {
    return { ok: false, message: IDEAL_SAVE_FAIL };
  }
}
