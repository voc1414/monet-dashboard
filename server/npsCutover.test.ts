import { expect, it } from "vitest";
import { planNpsCutover } from "../scripts/lib/npsCutover";

const oldRows = [["NPS点数","サロン名","口コミ作成日","No."], ["10","堀江院","2026/11/30","1"]];
const head = ["日時","ID","院コード","院","おすすめ度"];
const verified = ["2026-12-01 00:00:00","new:1","horie","堀江院",0];
const settings = {oldRows,cutoverDay:"2026-12-01",mapOldStore:(s:string)=>s,newStores:new Map([["horie","堀江院"]]),approvedNewIds:new Set(["new:1"])};

it("keeps history, handles midnight in JST and rejects duplicate inflation", () => {
  const p = planNpsCutover({...settings,newRows:[head,verified,verified]});
  expect(p.blockers).toEqual([]);
  expect(p.duplicateIds).toBe(1);
  expect(p.combined && [...p.combined]).toEqual([
    ["2026-11|堀江院",{count:1,balance:1}],["2026-12|堀江院",{count:1,balance:-1}],
  ]);
});
it("does not silently admit pre-launch or unreviewed data", () => {
  const p = planNpsCutover({...settings,newRows:[head,["2026-11-25 23:20:11","trial","horie","堀江院",10],["2026-12-01 08:00:00","unknown","horie","堀江院",8]]});
  expect(p.beforeCutover).toBe(1); expect(p.pendingCount).toBe(1);
  expect(p.blockers).toContain("no-verified-live-response"); expect(p.combined).toBeNull();
});
it("blocks overlap, gaps, missing score, bad date and conflicting ids", () => {
  const p = planNpsCutover({...settings,cutoverDay:"2026-11-30",newRows:[head,verified,["2026-12-02 08:00:00","new:1","horie","堀江院",7]]});
  expect(p.blockers).toContain("source-period-overlap"); expect(p.conflictingIds).toBe(1);
  const g = planNpsCutover({...settings,cutoverDay:"2026-12-03",newRows:[head,["2026-12-03 00:00:00","new:1","horie","堀江院",10],["2026-12-03 00:00:01","missing","horie","堀江院",""],["2026-11-31 00:00:00","bad","horie","堀江院",10]]});
  expect(g.blockers).toContain("unverified-gap"); expect(g.invalidRows).toBe(2); expect(g.combined).toBeNull();
});
it("refuses ambiguous headers and mismatched store codes", () => {
  expect(()=>planNpsCutover({...settings,newRows:[[...head,"ID"],verified]})).toThrow("header");
  const p = planNpsCutover({...settings,newRows:[head,["2026-12-01 00:00:00","new:1","horie","福島院",10]]});
  expect(p.unmappedStores).toBe(1); expect(p.combined).toBeNull();
});

it("blocks a partial launch even when one of several new responses is verified", () => {
  const pending = ["2026-12-01 12:00:00", "new:2", "horie", "堀江院", 9];
  const p = planNpsCutover({...settings,newRows:[head,verified,pending]});
  expect(p.pendingCount).toBe(1);
  expect(p.blockers).toContain("unverified-live-rows");
  expect(p.combined).toBeNull();
  expect(p.historyCount).toBe(1);
  const ready = planNpsCutover({...settings,approvedNewIds:new Set(["new:1","new:2"]),newRows:[head,verified,pending]});
  expect(ready.blockers).toEqual([]);
  expect(ready.combined?.get("2026-12|堀江院")).toEqual({count:2,balance:0});
});
