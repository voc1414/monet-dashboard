// Server-side generation only. Never import a private snapshot into browser code.
const labels=['store','hope','employment','stage','oldStatus'];
const lists={store:'store',hope:'hope',employment:'employment',stage:'stage',oldStatus:'oldStatus'};
const integer=n=>Number.isSafeInteger(n)&&n>=0;
const has=(o,k)=>Object.hasOwn(o,k);
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
export function publicRecruitSnapshot(input, taxonomy) {
  if(!object(input)||!object(taxonomy)||!object(input.options)||!Array.isArray(input.cells)
      ||!integer(input.rowCount)||typeof input.syncedAt!=='string'||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?(?:Z|[+-]\d\d:\d\d)$/.test(input.syncedAt)||
      !Number.isFinite(Date.parse(input.syncedAt))) throw Error('invalid aggregate metadata');
  const allowed={};
  for(const k of labels){
    const raw=taxonomy[lists[k]];
    if(!Array.isArray(raw)||raw.some(x=>typeof x!=='string'||x.length>100)) throw Error('missing trusted taxonomy');
    allowed[k]=new Set(['',...raw]);
  }
  function safe(k,value){if(!allowed[k].has(value)) throw Error('unreviewed aggregate label');return value;}
  const options={};
  for(const k of ['stage','employment','store']){
    if(!Array.isArray(input.options[k])) throw Error('invalid aggregate options');
    options[k]=input.options[k].map(x=>safe(k,x));
  }
  let total=0;
  const cells=input.cells.map(row=>{
    if(!object(row)||typeof row.dashboardTarget!=='boolean'||!integer(row.count)) throw Error('invalid aggregate count');
    total+=row.count;
    if(!integer(total)||total>input.rowCount) throw Error('aggregate exceeds source row count');
    return {...Object.fromEntries(labels.map(k=>[k,safe(k,row[k])])),dashboardTarget:row.dashboardTarget,count:row.count};
  });
  const output={syncedAt:input.syncedAt,rowCount:input.rowCount,options,cells};
  if(has(input,'reviewPending')){
    if(!integer(input.reviewPending)||input.reviewPending>input.rowCount) throw Error('invalid pending count');
    output.reviewPending=input.reviewPending;
  }
  return output;
}
