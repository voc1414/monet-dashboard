/**
 * スプレッドシートを画面がその場で読む項目。Meta の配信指標と Mac mini 由来はここには入れない。
 * 項目IDと、どのシートが要るかだけ。店名や金額は持たない。
 */

import { one } from "./item";
import type { Probe } from "./probe";
import type { ItemResult } from "../compare";

export const SHEET_IDS = ["A4", "AK3", "AK4", "AF2", "AF3", "CO1", "CO2", "COs1", "COs2"] as const;

/** monet の各行の最初の日付。画面の「データ最新日」と完全一致で比べる。 */
export function latestMonetDate(csv: string): string | null {
  let max = "";
  for (const line of csv.split(/\n/)) {
    const found = line.match(/\d{4}-\d{2}-\d{2}/);
    if (found && found[0] > max) max = found[0];
  }
  return max || null;
}

export function sheetItems(probe: Probe): ItemResult[] {
  return SHEET_IDS.map((id) => {
    const sourceOk = id.startsWith("CO")
      ? probe.counseling
      : id === "AF2"
        ? probe.monet && probe.lmessage
        : id === "AF1"
          ? probe.monet
          : probe.lmessage;
    const latest = id === "AF1" ? latestMonetDate(probe.csv.monet ?? "") : null;
    return one(id, sourceOk, latest ? [latest] : null, probe.screen[id] ?? null);
  });
}
