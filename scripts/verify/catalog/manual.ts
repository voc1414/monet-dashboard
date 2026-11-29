/**
 * 手作業の13項目。店舗診断のスナップショットと、HPB費用の定数。
 * 自動では書き換えない。ファイルが無ければ未接続。画面の値が無ければデータなし。
 * 全店合計は、ファイルの数値を画面と同じ表記にして、完全一致で比べる。
 */

import { readFileSync } from "node:fs";
import type { ItemResult } from "../compare";
import { one } from "./item";
import type { Probe } from "./probe";

export const MANUAL_IDS = ["D1", "D2", "D3", "D4", "D5", "D6", "D7", "D8", "D9", "D10", "D11", "D12", "A3"] as const;

function yen(n: number): string {
  return "¥" + Math.round(n).toLocaleString("ja-JP");
}

/** スナップショットの全店合計を、画面の5つの表記にする。読めなければ null。 */
export function diagnosisTotals(text: string): string[] | null {
  const block = text.match(/totals:\s*\{([^}]+)\}/);
  if (!block) return null;
  const num = (key: string) => {
    const found = block[1].match(new RegExp(`${key}:\\s*(\\d+)`));
    return found ? Number(found[1]) : null;
  };
  const spend = num("spendYen");
  const leads = num("leads");
  const line = num("lineReg");
  const cost = num("costPerRegYen");
  const rate = num("regRatePct");
  if (spend == null || leads == null || line == null || cost == null || rate == null) return null;
  return [yen(spend), leads.toLocaleString("ja-JP"), line.toLocaleString("ja-JP"), yen(cost), `${rate}%`];
}

export function manualItems(probe: Probe): ItemResult[] {
  let totals: string[] | null = null;
  if (probe.manual) {
    try {
      totals = diagnosisTotals(readFileSync(new URL("../../../client/src/data/adsDiagnosis/2026-11-29.ts", import.meta.url), "utf8"));
    } catch {
      totals = null;
    }
  }
  return MANUAL_IDS.map((id) => one(id, probe.manual, id === "D12" ? totals : null, probe.screen[id] ?? null));
}
