import { describe, expect, it, vi } from "vitest";
import { generateKeyPair, SignJWT } from "jose";
import { buildPrivateNpsHandler, verifyIapAssertion } from "../scripts/lib/privateNpsHttp";

const aud="/projects/123456789/locations/asia-northeast1/services/synthetic-private-nps";
const request=(options: RequestInit={})=>new Request("https://test.invalid/api/nps/monthly",options);
const totals=async()=>({historyCount:1,excludedBeforeCutover:0,unverifiedRows:1,blockers:["no-verified-live-response"],
  history:[{month:"2026-11",responses:1,nps:100}],combined:null});

describe("private NPS access boundary",()=>{
  it("refuses to start without a service-bound IAP audience",()=>{
    expect(()=>buildPrivateNpsHandler({audience:"",totals})).toThrow("IAP audience");
  });
  it("does not fetch data for no assertion, ordinary identity header, or rejected assertions",async()=>{
    const load=vi.fn(totals); const verify=vi.fn(async()=>false);
    const app=buildPrivateNpsHandler({audience:aud,totals:load,verify});
    expect((await app(request())).status).toBe(401);
    expect((await app(request({headers:{"x-goog-authenticated-user-email":"accounts.google.com:example@example.test"}}))).status).toBe(401);
    expect((await app(request({headers:{"x-goog-iap-jwt-assertion":"forged"}}))).status).toBe(401);
    expect(load).not.toHaveBeenCalled();
  });
  it("verifies signature, expiry and audience before returning an aggregate, never caching it",async()=>{
    const keys=await generateKeyPair("ES256");
    const now=Math.floor(Date.now()/1000);
    const make=(audience:string,issuer="https://cloud.google.com/iap",expires=now+120)=>
      new SignJWT({sub:"synthetic-viewer"}).setProtectedHeader({alg:"ES256"}).setIssuer(issuer)
        .setAudience(audience).setIssuedAt(now-100).setExpirationTime(expires).sign(keys.privateKey);
    const app=buildPrivateNpsHandler({audience:aud,totals,verify:verifyIapAssertion(async()=>keys.publicKey)});
    for(const token of [await make(aud+"/other"),await make(aud,"https://wrong.invalid"),await make(aud,"https://cloud.google.com/iap",now-40)]){
      expect((await app(request({headers:{"x-goog-iap-jwt-assertion":token}}))).status).toBe(401);
    }
    const token=await make(aud);
    const r=await app(request({headers:{"x-goog-iap-jwt-assertion":token}}));
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toBe("private, no-store");
    expect(await r.json()).toEqual({historyCount:1,blockers:["no-verified-live-response"],
      history:[{month:"2026-11",responses:1,nps:100}],combined:null});
  });
  it("fails closed without exposing the upstream error or serving a write route",async()=>{
    const app=buildPrivateNpsHandler({audience:aud,totals:async()=>{throw new Error("secret upstream details")},verify:async()=>true});
    const r=await app(request({headers:{"x-goog-iap-jwt-assertion":"fixture"}}));
    expect(r.status).toBe(503);
    expect(await r.json()).toEqual({error:"source-unavailable"});
    expect((await app(request({method:"POST"}))).status).toBe(404);
  });
});
