/**
 * スプレッドシートを画面がその場で読む項目。Meta の配信指標と Mac mini 由来はここには入れない。
 * 項目IDと、どのシートが要るかだけ。店名や金額は持たない。
 */

import { one } from "./item";
import type { Probe } from "./probe";
import type { ItemResult } from "../compare";

export const SHEET_IDS = ["A4", "AK3", "AK4", "AF2", "AF3", "CO1", "CO2", "COs1", "COs2"] as const;

export function sheetItems(probe: Probe): ItemResult[] {
  return SHEET_IDS.map((id) => {
    const sourceOk = id.startsWith("CO") ? probe.counseling : id === "AF2" ? probe.monet && probe.lmessage : probe.lmessage;
    return one(id, sourceOk, null, probe.screen[id]);
  });
}
