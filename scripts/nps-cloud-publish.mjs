import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const stores = new Set(['堀江院2nd','春日院','堀江院','楽々園院','高槻院','土橋院','岡本院','福島院','下伊福院','姪浜院','本通り院']);
const keys = (o, list) => !!o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).sort().join('|')===list;
export function parse(doc) {
  if (!keys(doc,'fromMonth|rows|version') || doc.version!==1 || doc.fromMonth!=='2026-12' || !Array.isArray(doc.rows) || !doc.rows.length) throw Error('invalid aggregate schema');
  const index=new Map();
  for (const row of doc.rows) {
    if (!keys(row,'balance|month|responses|store') || !/^\d{4}-(0[1-9]|1[0-2])$/.test(row.month) || row.month<doc.fromMonth || !stores.has(row.store) || !Number.isSafeInteger(row.responses) || row.responses<1 || !Number.isSafeInteger(row.balance) || Math.abs(row.balance)>row.responses) throw Error('invalid aggregate row');
    const k=row.month+'|'+row.store;
    if(index.has(k)) throw Error('duplicate aggregate key');
    index.set(k,{month:row.month,store:row.store,responses:row.responses,balance:row.balance});
  }
  return index;
}
export function compare(candidate, baseline) {
  const now=parse(candidate), prev=parse(baseline);
  let diff=0;
  for(const [k,a] of prev) {
    const b=now.get(k), delta=b?.responses-a.responses;
    if (!b || delta<0 || Math.abs(b.balance-a.balance)>delta) throw Error('aggregate would regress or change recorded scores');
    diff+=delta;
  }
  for(const [k,b] of now) if(!prev.has(k)) diff+=b.responses;
  return diff;
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const [candidateFile,mainFile,liveFile,out]=process.argv.slice(2);
  const read=f=>JSON.parse(readFileSync(f,'utf8'));
  const candidate=read(candidateFile),main=read(mainFile),live=read(liveFile);
  const mainDelta=compare(candidate,main), liveDelta=compare(candidate,live);
  const rows=[...parse(candidate).values()].sort((a,b)=>a.month.localeCompare(b.month)||a.store.localeCompare(b.store,'ja'));
  const clean={version:1,fromMonth:'2026-12',rows};
  writeFileSync(out,JSON.stringify(clean)+'\n');
  console.log(JSON.stringify({mainDelta,liveDelta,total:rows.reduce((n,x)=>n+x.responses,0),sites:new Set(rows.map(x=>x.store)).size}));
}
