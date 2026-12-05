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
export function storeReleaseTotals(
 legacy:readonly {date:string;storeShort:string;npsScore:number}[], published:NpsStoreRelease|null,
 selectedStore:string, selectedMonths:readonly string[]|"all",
){
 const totals=new Map<string,{count:number,balance:number}>();
 const add=(s:string,m:string,count:number,balance:number)=>{
  if(!s.trim()||(selectedStore!=="all"&&s!==selectedStore)||(selectedMonths!=="all"&&!selectedMonths.includes(m)))return;
  const t=totals.get(s)??{count:0,balance:0};t.count+=count;t.balance+=balance;totals.set(s,t);
 };
 for(const v of legacy){
  const m=v.date.slice(0,7).replace(/\//g,"-");
  if(published&&m>=published.fromMonth)continue;
  add(v.storeShort,m,1,v.npsScore>=9?1:v.npsScore<=6?-1:0);
 }
 for(const v of published?.rows??[])add(v.store,v.month,v.responses,v.balance);
 return [...totals].map(([shortName,t])=>({shortName,totalResponses:t.count,npsScore:Math.round(100*t.balance/t.count)}))
  .sort((a,b)=>a.shortName.localeCompare(b.shortName,"ja"));
}
