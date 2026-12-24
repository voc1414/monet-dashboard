/** Read only published store/date columns, plus store/month net-sales totals when a store has no row. */
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync, appendFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { STORE_MASTER } from "../../client/src/data/storeMaster.ts";
import { coverageSummary } from "./salonboard_coverage_summary.mjs";
import { judgeMissing, missingStores, storeAliases } from "./salonboard_no_sales.mjs";

function report(result) {
  console.log(JSON.stringify(result));
  if (process.env.GITHUB_STEP_SUMMARY) {
    try { appendFileSync(process.env.GITHUB_STEP_SUMMARY, coverageSummary(result)); }
    catch { console.warn("Could not append the coverage summary."); }
  }
}

const sheet = (name, range) => `https://docs.google.com/spreadsheets/d/1nR36MMsbtAT8f2ccYLBTZjZ4ESin9odmgWN2xP3oVSE/gviz/tq?tqx=out:csv&sheet=${name}&range=${range}&headers=1`;
async function readCsv(url) {
  const resp = await fetch(url,{signal:AbortSignal.timeout(15_000),cache:"no-store"});
  if (!resp.ok || !resp.headers.get("content-type")?.toLowerCase().includes("text/csv")) {
    throw new Error("unsupported response");
  }
  if (Number(resp.headers.get("content-length")) > 1_000_000) throw new Error("unexpected size");
  const csv = await resp.text();
  if (Buffer.byteLength(csv)>1_000_000) throw new Error("unexpected size");
  return csv;
}
const now = new Date();
const local = new Intl.DateTimeFormat("en", {timeZone:"Asia/Tokyo",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(now);
const v = Object.fromEntries(local.map(({type,value})=>[type,value]));
const yesterday = new Date(Date.UTC(+v.year,+v.month-1,+v.day) - 86400000).toISOString().slice(0,10);
const roster = STORE_MASTER.filter((store)=>store.openedOn && store.openedOn<=yesterday).map(store=>store.name);
if (v.hour+v.minute < "0830") {
  report({status:"not_due", expected_date:yesterday});
  process.exit(0);
}

let temp;
try {
  const csv = await readCsv(sheet("daily_new","A:B"));
  const aliases = storeAliases(csv,STORE_MASTER);
  const missing = missingStores(csv,aliases,roster,yesterday);
  // 行がない院があるときだけ、月の純売上（店舗・年月・純売上の3列）を2つ読んで見分ける。読めなければ欠けのまま扱う
  const [summaryCsv,officialCsv] = missing.length
    ? await Promise.all(["sales_summary","store_official"].map(name=>readCsv(sheet(name,"A:C")).catch(()=>null)))
    : [null,null];
  const judged = judgeMissing({missing,rosterSize:roster.length,day:yesterday,summaryCsv,officialCsv,stores:STORE_MASTER});
  const noSales = judged.filter(j=>j.verdict==="no_sales").map(j=>j.store);
  temp = mkdtempSync(join(tmpdir(),"monet-coverage-"));
  const fixture = join(temp,"cover.csv"), profile = join(temp,"profile.json");
  writeFileSync(fixture,csv,{mode:0o600});
  writeFileSync(profile,JSON.stringify({expected_stores:roster,aliases,no_sales_by_date:{[yesterday]:noSales}}),{mode:0o600});
  const code = spawnSync("python3",[
    fileURLToPath(new URL("./salonboard_outage.py",import.meta.url)),
    "--fixture",fixture,"--profile",profile,"--clock",now.toISOString().replace(/Z$/, "+00:00")
  ],{encoding:"utf8",timeout:10_000});
  if (code.error || !code.stdout) throw new Error("checker unavailable");
  const result = {...JSON.parse(code.stdout),missing_stores:judged};
  // Coverage is not independent evidence that the extractor succeeded.
  report(result);
  process.exitCode = code.status === 0 ? 0 : 1;
} catch {
  report({status:"source_unavailable",expected_date:yesterday,heartbeat:"unknown"});
  process.exitCode = 1;
} finally {
  if (temp) rmSync(temp,{recursive:true,force:true});
}
