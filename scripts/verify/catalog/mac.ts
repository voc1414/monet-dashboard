/**
 * Mac mini（サロンボード）由来。store_official が読めなければ未接続。
 * シートが空だったときの中身は、画面の値と期待値が揃うまで一致にしない。
 */

import type { ItemResult } from "../compare";
import { one } from "./item";
import type { Probe } from "./probe";

export const MAC_IDS = [
  "A7", "A8", "A9",
  "H2", "H3", "H4", "H5",
  "HC1", "HC2", "HC3", "HC4",
  "SD1", "SD2", "SD3", "SD13",
  "SL1", "SL3",
  "SDt1", "SDt2", "SDt3", "SDt4", "SDt5", "SDt7", "SDt13",
  "SDs3", "SDs6",
  "E1", "E2", "E3",
] as const;

export function macItems(probe: Probe): ItemResult[] {
  return MAC_IDS.map((id) => one(id, probe.salon, null, probe.screen[id]));
}
