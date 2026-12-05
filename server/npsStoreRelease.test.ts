import {describe,it,expect} from "vitest";
import {readApprovedStoreRelease,storeReleaseTotals} from "../client/src/lib/npsStoreRelease";
const old=[
 {storeShort:"A院",date:"2026/11/22",npsScore:10},{storeShort:"A院",date:"2026/11/23",npsScore:8},
 {storeShort:"A院",date:"2026/12/05",npsScore:0},{storeShort:"B院",date:"2026/11/25",npsScore:0},
];
const fixture={version:1,fromMonth:"2026-12",rows:[{month:"2026-12",store:"A院",responses:3,balance:2},{month:"2026-12",store:"B院",responses:1,balance:-1}]};
describe("existing dashboard aggregate migration",()=>{
 it("keeps old values when nothing is approved",()=>expect(storeReleaseTotals(old,null,"A院",["2026-12"])).toEqual([{shortName:"A院",totalResponses:1,npsScore:-100}]));
 it("uses the existing store and month filters without double counting December",()=>expect(storeReleaseTotals(old,readApprovedStoreRelease(fixture),"A院",["2026-12"])).toEqual([{shortName:"A院",totalResponses:3,npsScore:67}]));
 it("weights counts for selected ranges instead of averaging averages",()=>expect(storeReleaseTotals(old,readApprovedStoreRelease(fixture),"A院","all")).toEqual([{shortName:"A院",totalResponses:5,npsScore:60}]));
 it("filters the legacy period unchanged",()=>expect(storeReleaseTotals(old,readApprovedStoreRelease(fixture),"A院",["2026-11"])).toEqual([{shortName:"A院",totalResponses:2,npsScore:50}]));
 it("does not accept raw responses or identifying fields",()=>expect(readApprovedStoreRelease({...fixture,rows:[{...fixture.rows[0],staff:"test"}]})).toBeNull());
 it("matches the existing Horie 2nd filter without merging Horie",()=>{
  const h={...fixture.rows[0],store:"堀江院 2nd"};
  const data=readApprovedStoreRelease({...fixture,rows:[h,{...h,store:"堀江院"}]});
  expect(storeReleaseTotals([],data,"堀江院2nd",["2026-12"])).toEqual([{shortName:"堀江院2nd",totalResponses:3,npsScore:67}]);
  expect(readApprovedStoreRelease({...fixture,rows:[h,{...h,store:"堀江院2nd"}]})).toBeNull();
 });
 it("rejects invalid, empty, and duplicate snapshots",()=>{
  expect(readApprovedStoreRelease({...fixture,rows:[]})).toBeNull();
  expect(readApprovedStoreRelease({...fixture,rows:[fixture.rows[0],fixture.rows[0]]})).toBeNull();
  expect(readApprovedStoreRelease({...fixture,rows:[{...fixture.rows[0],balance:4}]})).toBeNull();
 });
});
