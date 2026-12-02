/**
 * 採用の店の窓から、席数・理想社員・理想パートを Notion の店舗一覧へ送る。
 * 受け口の URL は data/idealSync.json。空のあいだは送らない（画面は準備中）。
 * 合言葉は呼び出しの引数だけ。このファイルにも、保存する記録にも、置かない。
 * 送るのは変わった列だけ。理想を自動に戻すときは null。値は 0〜99 の整数か null。
 */
import config from "@/data/idealSync.json";

export const IDEAL_FIELDS = ["seats", "idealStaff", "idealPart"] as const;
export type IdealField = (typeof IDEAL_FIELDS)[number];
export type IdealValues = Record<IdealField, number | null>;

export const IDEAL_PREP_MESSAGE = "画面からの変更は準備中です（今は Notion の店舗一覧で変えてください）";
export const IDEAL_SAVE_NOTE = "保存すると Notion の店舗一覧が変わります。画面への反映は数分後です。";
export const IDEAL_SAVE_OK = "保存しました";
export const IDEAL_SAVE_FAIL = "保存できませんでした";
export const IDEAL_RANGE_MESSAGE = "0から99の整数にしてください";
export const IDEAL_UNCHANGED_MESSAGE = "変わった列はありません";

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

/** 変わった列だけ。自動へ戻す列は null のまま残す。 */
export function changedColumns(before: IdealValues, after: IdealValues): Partial<IdealValues> {
  const out: Partial<IdealValues> = {};
  for (const key of IDEAL_FIELDS) {
    if (before[key] !== after[key]) out[key] = after[key];
  }
  return out;
}

/** 記録に残す形。合言葉の欄は無い。 */
export function savedRecord(changes: Partial<IdealValues>): Partial<IdealValues> {
  const out: Partial<IdealValues> = {};
  for (const key of IDEAL_FIELDS) {
    if (key in changes) out[key] = changes[key] ?? null;
  }
  return out;
}

export type IdealPostResult = { ok: boolean; message: string };

/**
 * 合言葉は POST の本文にだけ載せ、応答は読まない（応答に合言葉が混ざっても画面へ出さない）。
 * 戻り値の message は決まった文言だけ。
 */
export async function postIdealChange(args: {
  url: string;
  store: string;
  saved: Partial<IdealValues>;
  passphrase: string;
  fetchImpl?: typeof fetch;
}): Promise<IdealPostResult> {
  const url = args.url.trim();
  if (!url) return { ok: false, message: IDEAL_PREP_MESSAGE };
  const saved = savedRecord(args.saved);
  if (Object.keys(saved).length === 0) return { ok: false, message: IDEAL_UNCHANGED_MESSAGE };
  for (const value of Object.values(saved)) {
    if (value !== null && (!Number.isInteger(value) || value < 0 || value > 99)) {
      return { ok: false, message: IDEAL_RANGE_MESSAGE };
    }
  }
  const fetchImpl = args.fetchImpl ?? fetch;
  try {
    const res = await fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ store: args.store, saved, passphrase: args.passphrase }),
    });
    await res.arrayBuffer().catch(() => undefined);
    if (!res.ok) return { ok: false, message: IDEAL_SAVE_FAIL };
    return { ok: true, message: IDEAL_SAVE_OK };
  } catch {
    return { ok: false, message: IDEAL_SAVE_FAIL };
  }
}

/** 送ったあとの合言葉。state は空に戻す。保存先は無い。 */
export function passphraseAfterSend(): "" {
  return "";
}
