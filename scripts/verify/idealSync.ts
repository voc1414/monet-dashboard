/**
 * R18 席数・理想の保存記録と、Notion 店舗一覧の今の値。
 * 記録が無い・URL 未設定・読めないときは nodata。記録 0 行は match。
 * 店ごとの最後の saved と、今の席数・理想社員・理想パートを比べる。
 * 保存より後に Notion で直した列（ページの last_edited_time が保存より新しいときに値が違う列）は比べない。
 * 店名・値はログに出さない。記録は IDEAL_SYNC_LOG_URL の GET だけ。
 * 照合ジョブ（evaluate / VERIFY_ROW_IDS）はまだ呼ばない。GAS が R18 を出してから入れる。
 */

export const IDEAL_SYNC_ID = "R18";

const FIELDS = ["seats", "idealStaff", "idealPart"] as const;
type Field = (typeof FIELDS)[number];

export type IdealSaveRow = {
  at: string;
  store: string;
  saved: Partial<Record<Field, number | null>>;
};

export type IdealStoreNow = {
  name: string;
  seats: number | null;
  idealStaff: number | null;
  idealPart: number | null;
  editedAt: string | null;
};

export type IdealItem = { id: typeof IDEAL_SYNC_ID; status: "match" | "mismatch" | "nodata" };

function cell(value: unknown): number | null | undefined {
  if (value === null) return null;
  if (typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 99) return value;
  return undefined;
}

function asRow(raw: unknown): IdealSaveRow | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.at !== "string" || !o.at || typeof o.store !== "string" || !o.store) return null;
  if (!o.saved || typeof o.saved !== "object") return null;
  const saved: IdealSaveRow["saved"] = {};
  for (const key of FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(o.saved, key)) continue;
    const value = cell((o.saved as Record<string, unknown>)[key]);
    if (value === undefined) return null;
    saved[key] = value;
  }
  if (Object.keys(saved).length === 0) return null;
  return { at: o.at, store: o.store, saved };
}

/** 配列、または { rows: 配列 }。合言葉の欄があっても捨てる。壊れていれば null。 */
export function parseIdealSaveLog(raw: unknown): IdealSaveRow[] | null {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === "object" && Array.isArray((raw as { rows?: unknown }).rows)
      ? (raw as { rows: unknown[] }).rows
      : null;
  if (!list) return null;
  const rows: IdealSaveRow[] = [];
  for (const item of list) {
    const row = asRow(item);
    if (!row) return null;
    rows.push(row);
  }
  return rows;
}

export function evaluateIdealSaved(log: IdealSaveRow[] | null, stores: IdealStoreNow[] | null): IdealItem {
  if (!log) return { id: IDEAL_SYNC_ID, status: "nodata" };
  if (log.length === 0) return { id: IDEAL_SYNC_ID, status: "match" };
  if (!stores) return { id: IDEAL_SYNC_ID, status: "nodata" };

  const latest = new Map<string, IdealSaveRow>();
  for (const row of log) {
    const prev = latest.get(row.store);
    if (!prev || Date.parse(row.at) >= Date.parse(prev.at)) latest.set(row.store, row);
  }
  const byName = new Map(stores.map((store) => [store.name, store]));
  let mismatch = false;
  for (const [name, saved] of latest) {
    const now = byName.get(name);
    if (!now) {
      mismatch = true;
      continue;
    }
    const savedAt = Date.parse(saved.at);
    const editedAt = now.editedAt ? Date.parse(now.editedAt) : Number.NaN;
    const editedAfter = !Number.isNaN(savedAt) && !Number.isNaN(editedAt) && editedAt > savedAt;
    for (const key of FIELDS) {
      if (!Object.prototype.hasOwnProperty.call(saved.saved, key)) continue;
      if (saved.saved[key] === now[key]) continue;
      if (editedAfter) continue;
      mismatch = true;
    }
  }
  return { id: IDEAL_SYNC_ID, status: mismatch ? "mismatch" : "match" };
}

/** 記録 URL が無い、失敗、壊れた JSON は null（照合は nodata）。本文は出さない。 */
export async function readIdealSaveLog(
  envUrl: string | undefined = process.env.IDEAL_SYNC_LOG_URL,
  fetchImpl: typeof fetch = fetch,
): Promise<IdealSaveRow[] | null> {
  const url = envUrl?.trim() ?? "";
  if (!url) return null;
  try {
    const res = await fetchImpl(url, { method: "GET" });
    if (!res.ok) {
      await res.arrayBuffer().catch(() => undefined);
      console.log(`ideal-log-read-failed ${res.status}`);
      return null;
    }
    return parseIdealSaveLog(await res.json());
  } catch {
    console.log("ideal-log-read-failed");
    return null;
  }
}
