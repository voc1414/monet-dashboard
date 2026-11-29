/**
 * Meta 由来の配信指標。トークンが無い、または広告アカウントのAPIが読めなければ未接続。
 * シートだけを見て一致にはしない。画面の値と、別に計算した期待値が両方あるときだけ比べる。
 */

import type { ItemResult } from "../compare";
import { one } from "./item";
import type { Probe } from "./probe";
import { latestMonetDate } from "./sheet";

export const META_IDS = [
  "A1", "A2", "A6", "A10", "A11", "A12", "A13",
  "AK1", "AK2", "AK5", "AK6", "AK7", "AK8", "AK9",
  "AC1", "AG1", "AF1",
] as const;

export function metaItems(probe: Probe): ItemResult[] {
  return META_IDS.map((id) => {
    if (id !== "AF1") return one(id, probe.metaApi, null, probe.screen[id] ?? null);
    const latest = latestMonetDate(probe.csv.monet ?? "");
    return one(id, probe.metaApi && probe.monet, latest ? [latest] : null, probe.screen.AF1 ?? null);
  });
}
