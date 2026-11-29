import type { ItemResult } from "../compare";

/** 元が読めなければ未接続。画面か期待値が無ければデータなし。両方あるときだけ、完全一致か不一致。 */
export function one(
  id: string,
  sourceOk: boolean,
  expected: string | null,
  seen: string | null | undefined,
): ItemResult {
  if (!sourceOk) return { id, status: "unconnected" };
  if (seen == null || expected == null) return { id, status: "nodata" };
  return { id, status: seen === expected ? "match" : "mismatch" };
}
