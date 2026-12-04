/**
 * ファンくるシートを匿名で読み、件数だけを画面の店舗名の畳み方と比べる。
 * 担当者名・表示名・ファイル名は出さない。
 */
import { normalizeStoreName } from "../../client/src/hooks/useFankuruData";
import { fancrewTotals, fetchFancrewCsv, foldFancrewStore } from "./independentFancrew";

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

async function main(): Promise<void> {
  const text = await fetchFancrewCsv();
  const mine = fancrewTotals(text);
  const lines = text.split("\n").filter((l) => l.trim());
  let foldMismatch = 0;
  const seen = new Map<string, Set<string>>();
  let kept = 0;
  let dropped = 0;
  let body = 0;
  let fallbackHits = 0;
  let withMonth = 0;
  let withDate = 0;
  let withFile = 0;
  let emptyAssignee = 0;
  const fallback = new Set(Object.keys({
    "大阪堀江院": 1, "大阪堀江院2nd": 1, "福岡姪浜院": 1, "福岡経浜院": 1, "広島楽々園院": 1,
    "大阪福島院": 1, "大阪高槻院": 1, "大阪|堀江院": 1, "姪浜院": 1, "堀江院": 1, "堀江院2nd": 1,
    "楽々園院": 1, "福島院": 1, "高槻院": 1, "岡山下伊福院": 1, "下伊福院": 1, "兵庫岡本院": 1, "岡本院": 1,
  }));
  for (const line of lines.slice(1)) {
    const cols = parseCSVLine(line);
    if (cols.length < 8) continue;
    body += 1;
    const raw = cols[0].trim();
    const fileId = cols[5].trim();
    if (fallback.has(raw)) fallbackHits += 1;
    if (cols[1].trim()) withMonth += 1;
    if (cols[2].trim()) withDate += 1;
    if (fileId) withFile += 1;
    if (!(cols[8] || "").trim()) emptyAssignee += 1;
    const screenStore = normalizeStoreName(raw);
    if (screenStore !== foldFancrewStore(raw)) foldMismatch += 1;
    const bag = seen.get(screenStore) ?? new Set<string>();
    if (bag.has(fileId)) dropped += 1;
    else {
      bag.add(fileId);
      seen.set(screenStore, bag);
      kept += 1;
    }
  }
  const pairs = [
    ["FK1", mine.bodyRows, body],
    ["FK2", mine.kept, kept],
    ["FK3", mine.stores, seen.size],
    ["FK4", mine.fallbackHits, fallbackHits],
    ["FK5", mine.withMonth, withMonth],
    ["FK6", mine.withDate, withDate],
    ["FK7", mine.withFile, withFile],
    ["FK8", mine.emptyAssignee, emptyAssignee],
    ["FK9", mine.droppedDupes, dropped],
  ] as const;
  const mismatches = [
    ...pairs.filter((p) => p[1] !== p[2]).map((p) => ({ id: p[0], store: "", month: "", count: Math.abs(p[1] - p[2]) })),
    ...(foldMismatch > 0 ? [{ id: "FK3", store: "", month: "", count: foldMismatch }] : []),
  ];
  console.log(JSON.stringify({
    official: [],
    extra: pairs.map((p) => ({ id: p[0], match: p[1] === p[2] ? "1/1" : "0/1", counted: false })),
    mismatches,
    foldMismatch,
  }, null, 2));
}

main().catch(() => {
  console.log("fancrew-dry-run-failed");
  process.exit(1);
});
