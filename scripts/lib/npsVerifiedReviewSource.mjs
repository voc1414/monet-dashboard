const datePattern=/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/;
const storePattern=/^[a-z][a-z0-9-]{0,23}$/;
const rowIdPattern=/^[a-z0-9][a-z0-9_-]{0,63}$/i;
const balanceOf=score=>score>=9?1:score<=6?-1:0;
export function summarizeVerifiedNps({values, receipts, stores, month}) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || !Array.isArray(values) || values.length>20000 || !Array.isArray(receipts) || receipts.length>20000) throw new Error('invalid shape');
  const head = values[0] ?? [];
  const keys = ['日時','ID','院コード','おすすめ度'].map(k=>{
    if (head.filter(h=>h===k).length!==1) throw new Error('invalid header');
    return head.indexOf(k);
  });
  const approved=new Map();
  for (const item of receipts) {
    if (!rowIdPattern.test(item.id) || !datePattern.test(item.stamp) || !item.stamp.startsWith(month+'-') || !stores.has(item.store) || approved.has(item.id)) throw new Error('invalid receipt');
    approved.set(item.id,item);
  }
  const ids=new Set(), results=new Map();
  let stillPending=0;
  for (const r of values.slice(1)) {
    const [date,id,store,score]=keys.map(i=>String(r[i]??'').trim());
    if (!date.startsWith(month+'-')) continue;
    if (!datePattern.test(date) || !rowIdPattern.test(id) || ids.has(id) || !storePattern.test(store) || !stores.has(store) || !/^(?:[0-9]|10)$/.test(score)) throw new Error('invalid row');
    ids.add(id);
    const verified=approved.get(id);
    if (!verified) { stillPending++; continue; }
    if (verified.stamp!==date || verified.store!==store) throw new Error('receipt mismatch');
    const acc=results.get(store)??{code:store,label:stores.get(store),responses:0,balance:0};
    acc.responses++;acc.balance+=balanceOf(Number(score));results.set(store,acc);
    approved.delete(id);
  }
  if (stillPending || approved.size) throw new Error('unverified source');
  return [...results.values()].sort((a,b)=>a.code.localeCompare(b.code));
}
export function connectVerifiedNpsSource({readProjectedRows,readReceipts,stores,month}) {
  if (typeof readProjectedRows!=='function'||typeof readReceipts!=='function') throw new Error('read-only clients required');
  return async ()=>{
    const [values, receipts] = await Promise.all([readProjectedRows(),readReceipts()]);
    return summarizeVerifiedNps({values,receipts,stores,month});
  };
}
