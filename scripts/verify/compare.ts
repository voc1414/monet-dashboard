/**
 * 照合結果のうち、外に出してよい形だけを作る。
 * id・match/mismatch/nodata/unconnected・checkedAt 以外はここに入れない。
 */

import { VERIFY_ROW_IDS } from "./items";

export type ItemStatus = "match" | "mismatch" | "nodata" | "unconnected";

export type ItemResult = { id: string; status: ItemStatus };

export function compareCount(id: string, expected: number | null, actual: number | null): ItemResult {
  if (expected === null || actual === null) return { id, status: "nodata" };
  return { id, status: expected === actual ? "match" : "mismatch" };
}

export function compareSet(id: string, expected: string[] | null, actual: string[] | null): ItemResult {
  if (!expected || !actual) return { id, status: "nodata" };
  const a = normSet(expected);
  const b = normSet(actual);
  if (a.length !== b.length) return { id, status: "mismatch" };
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return { id, status: "mismatch" };
  }
  return { id, status: "match" };
}

export function compareMap(
  id: string,
  expected: Record<string, string> | null,
  actual: Record<string, string> | null,
): ItemResult {
  if (!expected || !actual) return { id, status: "nodata" };
  const keys = new Set([...Object.keys(expected), ...Object.keys(actual)]);
  if (keys.size === 0) return { id, status: "nodata" };
  for (const key of keys) {
    if (expected[key] !== actual[key]) return { id, status: "mismatch" };
  }
  return { id, status: "match" };
}

function normSet(values: string[]): string[] {
  return [...new Set(values.map((s) => s.normalize("NFC").trim()).filter(Boolean))].sort();
}

export type PublicResult = {
  checkedAt: string;
  items: { id: string; status: ItemStatus }[];
};

/** 公開JSON。項目IDと状態と時刻だけ。 */
export function toPublicResult(checkedAt: string, items: ItemResult[]): PublicResult {
  return {
    checkedAt,
    items: items.map((item) => ({ id: item.id, status: item.status })),
  };
}

const ALLOWED_IDS = new Set<string>(VERIFY_ROW_IDS);

/** 公開してよいJSONだけを通す。条件を外れた結果は書かない。 */
export function publicText(result: PublicResult): string | null {
  if (!result.checkedAt || Number.isNaN(Date.parse(result.checkedAt))) return null;
  if (result.items.length !== VERIFY_ROW_IDS.length) return null;
  if (Object.keys(result).sort().join(",") !== "checkedAt,items") return null;
  for (const item of result.items) {
    if (Object.keys(item).sort().join(",") !== "id,status") return null;
    if (!ALLOWED_IDS.has(item.id)) return null;
    if (item.status !== "match" && item.status !== "mismatch" && item.status !== "nodata" && item.status !== "unconnected") return null;
  }
  const text = `${JSON.stringify({ checkedAt: result.checkedAt, items: result.items.map((item) => ({ id: item.id, status: item.status })) }, null, 2)}\n`;
  if (/[¥￥]|https?:|password|notion_token|1546811782844907/i.test(text)) return null;
  return text;
}

export function summarizeCounts(items: ItemResult[]): { match: number; mismatch: number; nodata: number; unconnected: number } {
  return {
    match: items.filter((i) => i.status === "match").length,
    mismatch: items.filter((i) => i.status === "mismatch").length,
    nodata: items.filter((i) => i.status === "nodata").length,
    unconnected: items.filter((i) => i.status === "unconnected").length,
  };
}

export class VerifySafeError extends Error {
  constructor(code: string) {
    super(code);
    this.name = "VerifySafeError";
  }
}
