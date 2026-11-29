import type { ItemResult } from "../compare";

/** 元が読めなければ未接続。画面か期待値が無ければデータなし。両方あるときだけ、文字の完全一致。 */
export function one(
  id: string,
  sourceOk: boolean,
  expected: string | string[] | null,
  seen: string | string[] | null | undefined,
): ItemResult {
  if (!sourceOk) return { id, status: "unconnected" };
  if (expected == null || seen == null || seen === "") return { id, status: "nodata" };
  const exp = Array.isArray(expected) ? expected : [expected];
  const act = Array.isArray(seen) ? seen : [seen];
  if (exp.length === 0 || act.length === 0) return { id, status: "nodata" };
  if (exp.length !== act.length) return { id, status: "mismatch" };
  const a = [...exp].sort();
  const b = [...act].sort();
  return { id, status: a.every((value, index) => value === b[index]) ? "match" : "mismatch" };
}
