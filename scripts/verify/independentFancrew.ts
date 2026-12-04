/**
 * ファンくるシート 1bbQT の件数だけを、画面の関数を使わずに数える。
 * 担当者名・表示名・ファイル名は戻り値にもログにも残さない。
 * 店舗名の対応表と店舗マスタの写しだけを使う。run.ts からは呼ばない。
 */
import { STORE_MASTER } from "../../client/src/data/storeMaster";

const URL = "https://docs.google.com/spreadsheets/d/1bbQT7eBb2Om1ODgsL_g0dx_bcw55j3RHRRJGr7xSwsg/gviz/tq?tqx=out:csv";

const FALLBACK: Record<string, string> = {
  "大阪堀江院": "堀江院",
  "大阪堀江院2nd": "堀江院2nd",
  "福岡姪浜院": "姪浜院",
  "福岡経浜院": "姪浜院",
  "広島楽々園院": "楽々園院",
  "大阪福島院": "福島院",
  "大阪高槻院": "高槻院",
  "大阪|堀江院": "堀江院",
  "姪浜院": "姪浜院",
  "堀江院": "堀江院",
  "堀江院2nd": "堀江院2nd",
  "楽々園院": "楽々園院",
  "福島院": "福島院",
  "高槻院": "高槻院",
  "岡山下伊福院": "下伊福院",
  "下伊福院": "下伊福院",
  "兵庫岡本院": "岡本院",
  "岡本院": "岡本院",
};

/** 公式の9項目（仕上がり・スタッフ・空間・金額、人ごとの件数）はこのシートの列では出ない。件数は extra。 */
export const FANCREW_ITEM_IDS = [] as const;

export type FancrewTotals = {
  bodyRows: number;
  kept: number;
  stores: number;
  fallbackHits: number;
  withMonth: number;
  withDate: number;
  withFile: number;
  emptyAssignee: number;
  droppedDupes: number;
};

function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') { current += '"'; i++; } else inQuotes = false;
      } else current += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ",") { result.push(current); current = ""; }
    else if (ch !== "\r") current += ch;
  }
  result.push(current);
  return result;
}

function compact(s: string): string {
  return (s || "").replace(/[\s　]/g, "");
}

function foldMaster(raw: string): string | null {
  const c = compact(raw);
  if (!c) return null;
  const full = STORE_MASTER.map((s) => ({ key: compact(s.name), name: s.name })).sort((a, b) => b.key.length - a.key.length);
  const stem = STORE_MASTER
    .map((s) => ({ key: compact(s.name).replace(/院/, ""), name: s.name }))
    .filter((s) => s.key.length >= 2)
    .sort((a, b) => b.key.length - a.key.length);
  for (const s of full) if (c.includes(s.key)) return s.name;
  for (const s of stem) if (c.includes(s.key)) return s.name;
  return null;
}

export function foldFancrewStore(raw: string): string {
  if (FALLBACK[raw]) return FALLBACK[raw];
  return foldMaster(raw) || raw;
}

export function fancrewTotals(text: string): FancrewTotals {
  const lines = text.split("\n").filter((l) => l.trim());
  const out: FancrewTotals = {
    bodyRows: 0, kept: 0, stores: 0, fallbackHits: 0, withMonth: 0,
    withDate: 0, withFile: 0, emptyAssignee: 0, droppedDupes: 0,
  };
  const seen = new Map<string, Set<string>>();
  for (const line of lines.slice(1)) {
    const cols = parseCSVLine(line);
    if (cols.length < 8) continue;
    out.bodyRows += 1;
    const rawStore = cols[0].trim();
    const month = cols[1].trim();
    const date = cols[2].trim();
    const fileId = cols[5].trim();
    const assignee = (cols[8] || "").trim();
    if (FALLBACK[rawStore]) out.fallbackHits += 1;
    if (month) out.withMonth += 1;
    if (date) out.withDate += 1;
    if (fileId) out.withFile += 1;
    if (!assignee) out.emptyAssignee += 1;
    const store = foldFancrewStore(rawStore);
    const bag = seen.get(store) ?? new Set<string>();
    if (bag.has(fileId)) {
      out.droppedDupes += 1;
    } else {
      bag.add(fileId);
      seen.set(store, bag);
      out.kept += 1;
    }
  }
  out.stores = seen.size;
  return out;
}

export async function fetchFancrewCsv(fetchImpl: typeof fetch = fetch): Promise<string> {
  const res = await fetchImpl(URL);
  if (!res.ok) throw new Error(`fancrew-sheet ${res.status}`);
  return res.text();
}
