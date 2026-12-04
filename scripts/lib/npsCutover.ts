/** Read-only cutover planner. It does not fetch, publish, or mutate either source. */
export type SheetCell = string | number | boolean | null | undefined;
export type NpsCandidate = { id: string; day: string; storeCode: string; store: string; score: number };
export type NpsPlan = {
  history: Map<string, { count: number; balance: number }>;
  historyCount: number;
  oldLatest: string | null;
  newLatest: string | null;
  newCount: number;
  pendingCount: number;
  beforeCutover: number;
  duplicateIds: number;
  invalidRows: number;
  unmappedStores: number;
  conflictingIds: number;
  blockers: string[];
  combined: Map<string, { count: number; balance: number }> | null;
};

const cell = (v: SheetCell) => String(v ?? "").trim();
const storeKey = (v: string) => v.normalize("NFKC").replace(/\s/g, "").toLowerCase();
function positions(row: SheetCell[], required: string[]) {
  return required.map(key => {
    const all = row.map(cell).map((entry, i) => entry.replace(/^\uFEFF/, "") === key ? i : -1).filter(i => i !== -1);
    if (all.length !== 1) throw new Error("Unexpected or duplicate NPS header");
    return all[0];
  });
}
function jstDay(raw: string, time: boolean) {
  const parts = (time
    ? /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec(raw)
    : /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(raw));
  if (!parts) return null;
  const [, y, m, d, h = "00", min = "00", sec = "00"] = parts;
  if (+h > 23 || +min > 59 || +sec > 59) return null;
  const iso = `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  const stamp = Date.parse(iso + "T00:00:00Z");
  return !Number.isNaN(stamp) && new Date(stamp).toISOString().startsWith(iso) ? iso : null;
}
function scoreOf(v: SheetCell) {
  const s = cell(v);
  return /^(?:[0-9]|10)$/.test(s) ? +s : null;
}
function nextDay(iso: string) {
  return new Date(Date.parse(iso + "T00:00:00Z") + 86400000).toISOString().slice(0, 10);
}
function tally(map: NpsPlan["history"], day: string, store: string, score: number) {
  const key = `${day.slice(0,7)}|${store}`;
  const t = map.get(key) ?? { count:0, balance:0 };
  t.count++;
  t.balance += score >= 9 ? 1 : score <= 6 ? -1 : 0;
  map.set(key,t);
}
const last = (a: string | null, b: string) => !a || b > a ? b : a;

export function planNpsCutover(input: {
  oldRows: SheetCell[][];
  newRows: SheetCell[][];
  mapOldStore: (raw: string) => string | undefined;
  newStores: ReadonlyMap<string,string>;
  cutoverDay?: string;
  /** Explicitly reviewed source IDs, not inferred from name, hour or score. */
  approvedNewIds?: ReadonlySet<string>;
  /** Require separate proof before treating a day gap as intentionally empty. */
  verifiedEmptyGap?: boolean;
}): NpsPlan {
  const [ , od, os, ox] = positions(input.oldRows[0] ?? [], ["No.","口コミ作成日","サロン名","NPS点数"]);
  const [nd, ni, nc, ns, nx] = positions(input.newRows[0] ?? [], ["日時","ID","院コード","院","おすすめ度"]);
  const start = input.cutoverDay ? jstDay(input.cutoverDay,false) : null;
  if (input.cutoverDay && (!start || start !== input.cutoverDay)) throw new Error("Cutover must be a valid ISO date in JST");
  const history: NpsPlan["history"] = new Map();
  let oldLatest: string | null = null, newLatest: string | null = null;
  let historyCount = 0, invalidRows = 0, unmappedStores = 0, duplicateIds = 0, pendingCount = 0, beforeCutover = 0;
  const newById = new Map<string,{row:NpsCandidate, signature:string}>();
  const conflicts = new Set<string>();
  for (const r of input.oldRows.slice(1)) {
    if (!r.some(v=>cell(v))) continue;
    const day = jstDay(cell(r[od]),false), score = scoreOf(r[ox]), store = input.mapOldStore(cell(r[os]));
    if (!day || score === null) { invalidRows++; continue; }
    if (!store) { unmappedStores++; continue; }
    oldLatest = last(oldLatest,day);
    historyCount++;
    tally(history,day,store,score);
  }
  for (const r of input.newRows.slice(1)) {
    if (!r.some(v=>cell(v))) continue;
    const stamp = cell(r[nd]), day = jstDay(stamp,true), score = scoreOf(r[nx]), id = cell(r[ni]);
    const code = storeKey(cell(r[nc])), store = input.newStores.get(code);
    if (!day || score === null || !id) { invalidRows++; continue; }
    // A label that disagrees with its approved code is never silently attributed.
    if (!store || storeKey(cell(r[ns])) !== storeKey(store)) { unmappedStores++; continue; }
    newLatest = last(newLatest,day);
    const signature = JSON.stringify(r.map(cell));
    const previous = newById.get(id);
    if (previous) {
      if (previous.signature === signature) duplicateIds++; else conflicts.add(id);
      continue;
    }
    newById.set(id,{row:{id,day,storeCode:code,store,score}, signature});
  }
  const accepted:NpsCandidate[]=[];
  for (const {row} of newById.values()) {
    if (start && row.day < start) { beforeCutover++; continue; }
    if (!input.approvedNewIds?.has(row.id)) { pendingCount++; continue; }
    accepted.push(row);
  }
  const blockers = [];
  if (!start) blockers.push("cutover-day-unconfirmed");
  if (!oldLatest || !historyCount) blockers.push("no-old-history");
  if (!accepted.length) blockers.push("no-verified-live-response");
  if (pendingCount) blockers.push("unverified-live-rows");
  if (invalidRows || unmappedStores || conflicts.size) blockers.push("source-row-needs-check");
  if (start && oldLatest) {
    if (oldLatest >= start) blockers.push("source-period-overlap");
    else if (nextDay(oldLatest) < start && !input.verifiedEmptyGap) blockers.push("unverified-gap");
  }
  let combined: NpsPlan["combined"] = null;
  if (blockers.length === 0) {
    combined = new Map([...history].map(([key,v])=>[key,{...v}]));
    for (const row of accepted) tally(combined,row.day,row.store,row.score);
  }
  return { history,historyCount,oldLatest,newLatest,newCount:newById.size,pendingCount,beforeCutover,duplicateIds,
    invalidRows,unmappedStores,conflictingIds:conflicts.size,blockers,combined };
}
