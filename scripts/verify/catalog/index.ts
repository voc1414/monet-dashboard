import type { ItemResult } from "../compare";
import { MAC_IDS, macItems } from "./mac";
import { META_IDS, metaItems } from "./meta";
import type { Probe } from "./probe";
import { SHEET_IDS, sheetItems } from "./sheet";

export const CATALOG_IDS: readonly string[] = [...SHEET_IDS, ...META_IDS, ...MAC_IDS];

export function catalogItems(probe: Probe): ItemResult[] {
  return [...sheetItems(probe), ...metaItems(probe), ...macItems(probe)];
}
