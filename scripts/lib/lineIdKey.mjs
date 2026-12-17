import { createHash } from "node:crypto";

/**
 * Notion「LINE ID」列の文字列 → 照合キーの配列（重複なし・並び固定）。
 * client/src/lib/lineIdKey.ts の lineIdKey と同じ規則（SHA-256 の先頭16文字）。テストで一致を確かめる。
 */
export function lineIdKeysOf(text) {
  const ids = String(text ?? "").match(/U[0-9a-f]{32}/gi) ?? [];
  const keys = ids.map((id) => createHash("sha256").update("U" + id.slice(1).toLowerCase()).digest("hex").slice(0, 16));
  return Array.from(new Set(keys)).sort();
}
