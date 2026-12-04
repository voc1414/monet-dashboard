/** Run: tsx scripts/verify/npsCutoverReport.ts <private-input.json>. Prints aggregates only. */
import { readFileSync } from "node:fs";
import { planNpsCutover, type SheetCell } from "../lib/npsCutover";

type Input = {
  oldRows: SheetCell[][];
  newRows: SheetCell[][];
  oldStores: Record<string,string>;
  newStores: Record<string,string>;
  cutoverDay?: string;
  approvedNewIds?: string[];
  verifiedEmptyGap?: boolean;
};

try {
  const file = process.argv[2];
  if (!file) throw new Error();
  const src: Input = JSON.parse(readFileSync(file,"utf8"));
  const old = new Map(Object.entries(src.oldStores));
  const output = planNpsCutover({
    oldRows: src.oldRows, newRows: src.newRows,
    mapOldStore: (raw) => old.get(raw),
    newStores: new Map(Object.entries(src.newStores)),
    cutoverDay: src.cutoverDay,
    approvedNewIds: new Set(src.approvedNewIds ?? []),
    verifiedEmptyGap: src.verifiedEmptyGap === true,
  });
  const months = (map: typeof output.history) => {
    const byMonth = new Map<string, { responses: number; balance: number; stores: number }>();
    for (const [key,v] of map) {
      const month = key.slice(0,7);
      const stats = byMonth.get(month) ?? {responses:0,balance:0,stores:0};
      stats.responses += v.count; stats.balance += v.balance; stats.stores++;
      byMonth.set(month,stats);
    }
    return [...byMonth].sort(([a],[b])=>a.localeCompare(b)).map(([month,v])=>({
      month,responses:v.responses,stores:v.stores,nps:Math.round(100*v.balance/v.responses)
    }));
  };
  console.log(JSON.stringify({...output,history:months(output.history),combined:output.combined ? months(output.combined):null},null,2));
  if (output.blockers.length) process.exitCode = 2;
} catch {
  console.error("NPS input is unreadable or invalid; neither source was changed.");
  process.exitCode = 3;
}
