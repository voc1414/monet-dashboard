import assert from 'node:assert/strict';
import test from 'node:test';
import {generateKeyPair, SignJWT} from 'jose';
import {buildReview} from '../lib/npsPrivateReviewView.mjs';
import {connectVerifiedNpsSource} from '../lib/npsVerifiedReviewSource.mjs';
const audience = '/projects/123/locations/asia-northeast1/services/test-private';
const date='2026-12-04 10:00:00';
const stores=new Map([['store-a','試験院A'],['store-b','試験院B']]);
const values=[['日時','ID','院コード','おすすめ度'],[date,'a1','store-a',10],[date,'b2','store-b',8]];
const receipts=[{stamp:date,id:'a1',store:'store-a'},{stamp:date,id:'b2',store:'store-b'}];
const read=(verified=receipts)=>connectVerifiedNpsSource({month:'2026-12',stores,readProjectedRows:async()=>values,readReceipts:async()=>verified});
const {privateKey,publicKey}=await generateKeyPair('ES256');
const token=(subject,aud=audience)=>new SignJWT({}).setProtectedHeader({alg:'ES256'}).setSubject(subject).setIssuer('https://cloud.google.com/iap').setAudience(aud).setIssuedAt().setExpirationTime('5m').sign(privateKey);
const makeApp=(readFn)=>buildReview({audience,keys:async()=>publicKey,roles:new Map([['test-admin','admin'],['test-branch','store:store-a']]),read:readFn});
const request=(key)=>new Request('https://test.invalid/review/nps',{headers:key?{'x-goog-iap-jwt-assertion':key}:{}});
test('管理用は全店、店舗用は自院のみを表示',async()=>{
  const app=makeApp(read());
  const full=await app(request(await token('test-admin')));
  const scoped=await app(request(await token('test-branch')));
  assert.equal(full.status,200); assert.equal(full.headers.get('cache-control'),'private, no-store');
  assert.match(await full.text(),/data-count="2".*試験院A.*試験院B/);
  const own=await scoped.text(); assert.match(own,/data-count="1".*試験院A/); assert.doesNotMatch(own,/試験院B/);
});
test('未ログイン、対象外の署名、権限のないアカウントからは読まない',async()=>{
  let reads=0; const app=makeApp(async()=>{reads++;return [];});
  assert.equal((await app(request())).status,401);
  assert.equal((await app(request(await token('test-admin',audience+'-wrong')))).status,401);
  assert.equal((await app(request(await token('test-outsider')))).status,403);
  assert.equal(reads,0);
});
test('受付記録が足りなければ不完全な数字を出さない',async()=>{
  const app=makeApp(read(receipts.slice(0,1))); const r=await app(request(await token('test-admin')));
  assert.equal(r.status,503); assert.doesNotMatch(await r.text(),/data-count|試験院/);
});
