/**
 * NPS、ファンくる、月末報告書、強化シート、計算項目。
 * 必要なシートが一つでも読めなければ未接続。画面の値が無ければデータなし。
 */

import type { ItemResult } from "../compare";
import { one } from "./item";
import type { Probe } from "./probe";

const NPS = ["H6", "SD5", "SD6", "SD7", "SD8", "SN1", "SN2", "SN3", "SL4", "SL5", "SLs1", "SLs2", "SV1", "SVs1"] as const;
const BOTH = ["SDt8", "SDt9", "SDt10", "SDt12", "SDs1", "SDs5", "SVD1", "SVD2", "SVD3"] as const;
const FANKURU = ["SD9", "SD10", "SD11", "SD12", "SL6", "SLs3", "SDt11", "SDs4", "SVD4"] as const;
const REPORT = ["HC5", "SD4", "SL2", "SL8", "SDt6", "SDt14", "SDs2", "N1", "N2", "N3"] as const;
const BOOST = ["N4", "N5", "N6", "N7"] as const;

export const SURVEY_IDS = [...NPS, ...BOTH, ...FANKURU, ...REPORT, ...BOOST, "A5", "SL7", "K1"] as const;

function sourceOk(id: string, probe: Probe): boolean {
  if ((NPS as readonly string[]).includes(id)) return probe.nps;
  if ((BOTH as readonly string[]).includes(id)) return probe.nps && probe.fankuru;
  if ((FANKURU as readonly string[]).includes(id)) return probe.fankuru;
  if ((REPORT as readonly string[]).includes(id)) return probe.report;
  if ((BOOST as readonly string[]).includes(id)) return probe.boost;
  if (id === "A5") return probe.lmessage;
  if (id === "SL7") return probe.nps && probe.fankuru && probe.report && probe.salon;
  if (id === "K1") return probe.report && probe.salon && probe.nps;
  return false;
}

export function surveyItems(probe: Probe): ItemResult[] {
  return SURVEY_IDS.map((id) => one(id, sourceOk(id, probe), null, probe.screen[id]));
}
