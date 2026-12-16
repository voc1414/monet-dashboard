import test from 'node:test';
import assert from 'node:assert/strict';
import {compare,parse,parseStaff} from './nps-cloud-publish.mjs';
const row=(responses=3,balance=2,store='岡本院',month='2026-12')=>({month,store,responses,balance});
const d=(...rows)=>({version:1,fromMonth:'2026-12',rows});
test('compare same',()=>assert.equal(compare(d(row()),d(row())),0));
test('accept defensible increment and new month',()=>assert.equal(compare(d(row(4,3),row(1,0,'岡本院','2027-01')),d(row())),2));
test('reject row loss',()=>assert.throws(()=>compare(d(row(2,2)),d(row()))));
test('reject store loss',()=>assert.throws(()=>compare(d(row()),d(row(),row(1,0,'土橋院')))));
test('reject same count changed score',()=>assert.throws(()=>compare(d(row(3,1)),d(row()))));
test('reject fields not in public schema',()=>assert.throws(()=>parse(d({...row(), privateId:'example'}))));
test('reject duplicates and invalid month',()=>{assert.throws(()=>parse(d(row(),row())));assert.throws(()=>parse(d(row(1,0,'土橋院','2026-13'))));});
test('reject unknown or impossible scores',()=>{assert.throws(()=>parse(d(row(1,0,'未登録院'))));assert.throws(()=>parse(d(row(1,2))));});
test('accept 本通り院 (opens 2026-12-21)',()=>assert.equal(compare(d(row(),row(1,1,'本通り院')),d(row())),1));
const hist=(...pairs)=>{const a=Array(11).fill(0);for(const [score,n] of pairs)a[score]+=n;return a;};
const srow=(staff,scores,store='岡本院',month='2026-12')=>({month,store,staff,scores});
const ds=(rows,staff)=>({...d(...rows),staff});
test('no staff key gives null and keeps old schema',()=>assert.equal(parseStaff(d(row())),null));
test('accept staff rows that add up to the store row',()=>{
  const doc=ds([row(3,2)],[srow('Satsuki',hist([10,2])),srow('',hist([8,1]))]);
  assert.equal(compare(doc,d(row(3,2))),0);
  assert.deepEqual(parseStaff(doc).map(x=>x.staff),['','Satsuki']);
});
test('reject staff rows that do not add up',()=>{
  assert.throws(()=>parseStaff(ds([row(3,2)],[srow('Satsuki',hist([10,2]))])));
  assert.throws(()=>parseStaff(ds([row(3,2)],[srow('Satsuki',hist([10,2],[5,1]))])));
  assert.throws(()=>parseStaff(ds([row(3,2),row(1,1,'土橋院')],[srow('Satsuki',hist([10,2],[8,1]))])));
});
test('reject extra fields, bad names and bad histograms in staff rows',()=>{
  assert.throws(()=>parseStaff(ds([row(1,1)],[{...srow('A',hist([10,1])),comment:'x'}])));
  assert.throws(()=>parseStaff(ds([row(1,1)],[srow('12345',hist([10,1]))])));
  assert.throws(()=>parseStaff(ds([row(1,1)],[srow(' A',hist([10,1]))])));
  assert.throws(()=>parseStaff(ds([row(1,1)],[srow('x'.repeat(41),hist([10,1]))])));
  assert.throws(()=>parseStaff(ds([row(1,1)],[srow('A',hist([10,1]).slice(1))])));
  assert.throws(()=>parseStaff(ds([row(1,1)],[srow('A',hist([10,1])),srow('A',hist())])));
  assert.throws(()=>parseStaff(ds([row(1,1)],[srow('A',hist([10,1])),srow('A',hist([9,1]))])));
});
