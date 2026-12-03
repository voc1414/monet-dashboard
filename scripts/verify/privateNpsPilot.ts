import { createServer } from "node:http";
import { buildPrivateNpsHandler } from "../lib/privateNpsHttp";
import { checkPrivateNpsSource } from "../lib/privateNpsSource";
import type { SheetCell } from "../lib/npsCutover";

const vars = process.env;
const id = vars.NPS_PRIVATE_SHEET_ID ?? "";
const oldId = vars.NPS_OLD_SHEET_ID ?? "";
const mode = vars.NPS_PILOT_MODE;
if (mode !== "fixture" && mode !== "compare") throw new Error("NPS pilot mode must be explicit");
const asMap = (raw: string|undefined) => {
  if (!raw) throw new Error("NPS store mappings must be configured");
  const o = JSON.parse(raw);
  if (o == null || typeof o!=="object" || Array.isArray(o) ||
      !Object.entries(o).every(([k,v])=>k.length>0&&typeof v==="string"&&v.length>0))
    throw new Error("Invalid NPS store mappings");
  return new Map<string,string>(Object.entries(o) as [string,string][]);
};
const mapOld = mode==="compare" ? asMap(vars.NPS_OLD_STORES) : new Map<string,string>();
const mapNew = mode==="compare" ? asMap(vars.NPS_NEW_STORES) : new Map<string,string>();
if (mode==="compare" && (!/^[A-Za-z0-9_-]{20,100}$/.test(id) || !/^[A-Za-z0-9_-]{20,100}$/.test(oldId)))
  throw new Error("NPS pilot sheet IDs must be configured");
async function googleAccessToken(): Promise<string> {
  const u=new URL("http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token");
  u.searchParams.set("scopes","https://www.googleapis.com/auth/spreadsheets.readonly");
  const r=await fetch(u,{headers:{"Metadata-Flavor":"Google"},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(7000)});
  if(!r.ok) throw new Error("Runtime credential unavailable");
  const v=await r.json() as {access_token?:unknown};
  if(typeof v.access_token!=="string"||!v.access_token) throw new Error("Runtime credential unavailable");
  return v.access_token;
}
function decodeGoogleCsv(csv:string) {
  let row:string[]=[], field="", quotes=false;
  const output:string[][]=[];
  for(let i=0;i<csv.length;i++){
    const ch=csv[i];
    if(ch==='"'){
      if(quotes && csv[i+1]==='"'){field+='"';i++;}
      else quotes=!quotes;
    } else if(ch===","&&!quotes){row.push(field);field="";}
    else if(ch==="\n"&&!quotes){row.push(field);output.push(row);field="";row=[];}
    else if(ch!=="\r"||quotes)field+=ch;
  }
  if(quotes) throw new Error("Invalid legacy data");
  if(row.length||field) output.push([...row,field]);
  return output;
}
async function readLegacy():Promise<SheetCell[][]>{
  // The legacy archive is already the source used by the existing dashboard.
  // Select only the four fields required for the migration pilot (no names or comments).
  const u=new URL("https://docs.google.com/spreadsheets/d/"+oldId+"/gviz/tq");
  u.searchParams.set("sheet","全店舗");u.searchParams.set("range","A:F");
  u.searchParams.set("headers","1");u.searchParams.set("tqx","out:csv");
  u.searchParams.set("tq","select A,B,C,F");
  const r=await fetch(u,{redirect:"error",cache:"no-store",signal:AbortSignal.timeout(10000)});
  if(!r.ok)throw new Error("Legacy NPS source unavailable");
  const rows=decodeGoogleCsv(await r.text());
  if(rows.length<2||rows.length>30001)throw new Error("Legacy NPS length outside expected range");
  return rows;
}
const app=buildPrivateNpsHandler({audience:vars.NPS_IAP_AUDIENCE??"",totals:async()=>{
  if(mode==="fixture")return{
    historyCount:1,excludedBeforeCutover:0,unverifiedRows:0,
    blockers:["fixture-only"],history:[{month:"2020-01",responses:1,nps:100}],combined:null,
  };
  const oldRows=await readLegacy();
  return await checkPrivateNpsSource({spreadsheetId:id,oldRows,mapOldStore:v=>mapOld.get(v),newStores:mapNew,
    cutoverDay:vars.NPS_CUTOVER_DAY,getAccessToken:googleAccessToken,
    // Pilot must not declare customers' rows confirmed or replace any live data.
    approvedNewIds:new Set(),verifiedEmptyGap:false});
}});
createServer(async(req,res)=>{
  try {
    const headers=new Headers();
    const token=req.headers["x-goog-iap-jwt-assertion"];
    if(typeof token==="string")headers.set("x-goog-iap-jwt-assertion",token);
    const response=await app(new Request(new URL(req.url??"/","http://local.invalid"),{method:req.method??"GET",headers}));
    res.writeHead(response.status,Object.fromEntries(response.headers));
    res.end(await response.text());
  } catch {res.writeHead(503,{"cache-control":"private, no-store"});res.end();}
}).listen(Number(vars.PORT??8080),"0.0.0.0");
