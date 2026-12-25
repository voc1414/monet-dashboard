import { calculateStoreStats, type NpsRecord } from "@/hooks/useNpsData";
// The existing dashboard may consume an approved aggregate, never response-level data.
export type NpsStoreMonth={month:string;store:string;responses:number;balance:number};
export type NpsStoreRelease={version:1;fromMonth:string;rows:NpsStoreMonth[]};
const month=/^20\d{2}-(0[1-9]|1[0-2])$/;
const validStore=(s:unknown):s is string=>typeof s==="string"&&s.length>0&&s.length<=80&&s===s.trim()&&!/[<>\x00-\x1f]/.test(s);
// The released survey already calls this store 堀江院2nd; its form also emits a spaced label.
const canonicalStore=(s:string)=>s.normalize("NFKC").replace(/\s/g,"")==="堀江院2nd"?"堀江院2nd":s;
const exact=(o:object,keys:string[])=>Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
export function readApprovedStoreRelease(input:unknown):NpsStoreRelease|null{
 if(!input||typeof input!=="object"||!exact(input,["version","fromMonth","rows"]))return null;
 const x=input as NpsStoreRelease;
 if(x.version!==1||!month.test(x.fromMonth)||!Array.isArray(x.rows)||!x.rows.length||x.rows.length>2400)return null;
 const seen=new Set<string>();
 for(const a of x.rows){
  if(!a||typeof a!=="object"||!exact(a,["month","store","responses","balance"])||!month.test(a.month)||a.month<x.fromMonth||!validStore(a.store)
   ||!Number.isSafeInteger(a.responses)||a.responses<1||a.responses>1000000||!Number.isSafeInteger(a.balance)||Math.abs(a.balance)>a.responses)return null;
  const k=canonicalStore(a.store)+"\t"+a.month;if(seen.has(k))return null;seen.add(k);
 }
 return {...x,rows:x.rows.map(a=>({...a,store:canonicalStore(a.store)}))};
}
/**
 * 店舗別NPS（/survey）。店舗一覧・店舗詳細と同じ行・同じ計算（useNpsData と calculateStoreStats）から出す。
 * 画面ごとに別の集計を読むと件数がずれるため、ここで独自に足さない（2026-12-25）。
 */
export function storeNpsTotals(records:readonly NpsRecord[], selectedStore:string, selectedMonths:readonly string[]|"all"){
 const picked=records.filter(r=>r.storeShort.trim()&&(selectedStore==="all"||r.storeShort===selectedStore)
  &&(selectedMonths==="all"||selectedMonths.includes(r.date.slice(0,7).replace(/\//g,"-"))));
 return calculateStoreStats(picked).map(({shortName,totalResponses,npsScore})=>({shortName,totalResponses,npsScore}))
  .sort((a,b)=>a.shortName.localeCompare(b.shortName,"ja"));
}
