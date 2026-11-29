import type { ItemResult } from "../compare";
import { MAC_IDS, macItems } from "./mac";
import { MANUAL_IDS, manualItems } from "./manual";
import { META_IDS, metaItems } from "./meta";
import type { Probe } from "./probe";
import { SHEET_IDS, sheetItems } from "./sheet";
import { SURVEY_IDS, surveyItems } from "./survey";

export const CATALOG_IDS: readonly string[] = [...SHEET_IDS, ...META_IDS, ...MAC_IDS, ...SURVEY_IDS, ...MANUAL_IDS];

export function catalogItems(probe: Probe): ItemResult[] {
  return [...sheetItems(probe), ...metaItems(probe), ...macItems(probe), ...surveyItems(probe), ...manualItems(probe)];
}
