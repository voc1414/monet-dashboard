import {describe,it,expect} from "vitest";
import {readApprovedStoreRelease,storeNpsTotals} from "../client/src/lib/npsStoreRelease";
import {calculateStoreStats,filterByMonth,mergeStaffRelease,readStaffRelease,type NpsRecord} from "../client/src/hooks/useNpsData";
const rec=(storeShort:string,date:string,npsScore:number,staff=""):NpsRecord=>({no:"1",date,storeName:storeShort,storeShort,menu:"",staff,npsScore,
 priceComment:"",spaceComment:"",staffComment:"",finishComment:"",review:""});
const at=(o:Record<number,number>)=>Array.from({length:11},(_,i)=>o[i]??0);
const old=[rec("A院","2026/11/22",10),rec("A院","2026/11/23",8),rec("A院","2026/12/05",0),rec("B院","2026/11/25",0),rec("","2026/11/25",0)];
const release=(rows:unknown[])=>readStaffRelease({version:1,fromMonth:"2026-12",rows});
const approved=release([{month:"2026-12",store:"A院",staff:"",scores:at({10:2,8:1})},{month:"2026-12",store:"B院",staff:"x",scores:at({3:1})}]);
const provisional=release([{month:"2026-12",store:"A院",staff:"y",scores:at({9:1})}]);
const records=mergeStaffRelease(old,approved,provisional);
describe("店舗別NPS（/survey）",()=>{
 it("12月は、照合済み・切替直後・前のシートの回答をすべて足す",()=>
  expect(storeNpsTotals(records,"A院",["2026-12"])).toEqual([{shortName:"A院",totalResponses:5,npsScore:40}]));
 it("11月以前は前のシートの回答だけで、今までと同じ",()=>
  expect(storeNpsTotals(records,"A院",["2026-11"])).toEqual([{shortName:"A院",totalResponses:2,npsScore:50}]));
 it("期間をまたぐときは件数で重みづけする",()=>
  expect(storeNpsTotals(records,"A院","all")).toEqual([{shortName:"A院",totalResponses:7,npsScore:43}]));
 it("集計が無ければ前のシートだけ",()=>
  expect(storeNpsTotals(old,"A院",["2026-12"])).toEqual([{shortName:"A院",totalResponses:1,npsScore:-100}]));
 it("店舗名の無い行は出さない",()=>
  expect(storeNpsTotals(records,"all",["2026-11"]).map(r=>r.shortName)).toEqual(["A院","B院"]));
 it("店舗一覧・店舗詳細と同じ件数・スコアになる",()=>{
  const home=calculateStoreStats(filterByMonth(records,"2026-12"),["A院","B院"]).map(s=>[s.shortName,s.totalResponses,s.npsScore]);
  expect(storeNpsTotals(records,"all",["2026-12"]).map(s=>[s.shortName,s.totalResponses,s.npsScore])).toEqual(home);
 });
});
const fixture={version:1,fromMonth:"2026-12",rows:[{month:"2026-12",store:"A院",responses:3,balance:2},{month:"2026-12",store:"B院",responses:1,balance:-1}]};
describe("公開された店舗別集計の検査",()=>{
 it("does not accept raw responses or identifying fields",()=>expect(readApprovedStoreRelease({...fixture,rows:[{...fixture.rows[0],staff:"test"}]})).toBeNull());
 it("reads the spaced Horie 2nd label as one store",()=>{
  const h={...fixture.rows[0],store:"堀江院 2nd"};
  expect(readApprovedStoreRelease({...fixture,rows:[h,{...h,store:"堀江院"}]})?.rows.map(r=>r.store)).toEqual(["堀江院2nd","堀江院"]);
  expect(readApprovedStoreRelease({...fixture,rows:[h,{...h,store:"堀江院2nd"}]})).toBeNull();
 });
 it("rejects invalid, empty, and duplicate snapshots",()=>{
  expect(readApprovedStoreRelease({...fixture,rows:[]})).toBeNull();
  expect(readApprovedStoreRelease({...fixture,rows:[fixture.rows[0],fixture.rows[0]]})).toBeNull();
  expect(readApprovedStoreRelease({...fixture,rows:[{...fixture.rows[0],balance:4}]})).toBeNull();
 });
});
