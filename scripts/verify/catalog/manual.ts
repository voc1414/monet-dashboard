/**
 * 手作業の13項目。店舗診断のスナップショットと、HPB費用の定数。
 * 自動では書き換えない。ファイルが無ければ未接続。画面の値が無ければデータなし。
 */

import type { ItemResult } from "../compare";
import { one } from "./item";
import type { Probe } from "./probe";

export const MANUAL_IDS = ["D1", "D2", "D3", "D4", "D5", "D6", "D7", "D8", "D9", "D10", "D11", "D12", "A3"] as const;

export function manualItems(probe: Probe): ItemResult[] {
  return MANUAL_IDS.map((id) => one(id, probe.manual, null, probe.screen[id]));
}
