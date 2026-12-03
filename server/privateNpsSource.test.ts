import { describe, expect, it, vi } from "vitest";
import { checkPrivateNpsSource } from "../scripts/lib/privateNpsSource";

const id = "synthetic_sheet_identifier";
const identity = [["日時","ID","院コード","院"],["2026-12-03 10:00:00","sample-1","a","院A"]];
const scores = [["おすすめ度"],["8"]];
const mockBatch = (left = identity, right = scores, sheet = id) => ({
  spreadsheetId: sheet,
  valueRanges: [{majorDimension: "ROWS", values: left}, {majorDimension: "ROWS", values: right}],
});
const json = (body: unknown,status=200) => new Response(JSON.stringify(body), {status});
const input = {spreadsheetId:id, oldRows:[["No.","口コミ作成日","サロン名","NPS点数"],["1","2026/11/30","院A","10"]],
  mapOldStore:(v:string)=>v,newStores:new Map([["a","院A"]]),cutoverDay:"2026-12-03",verifiedEmptyGap:true,
  approvedNewIds:new Set(["sample-1"]),getAccessToken:async()=>"inert-test-token"};

describe("private Sheets read-only pilot",()=>{
  it("projects only date, id, branch, and score with scoped authenticated reads; returns aggregates", async()=>{
    const request=vi.fn<typeof fetch>().mockResolvedValue(json(mockBatch()));
    const res=await checkPrivateNpsSource({...input,request});
    expect(res.combined).toEqual([{month:"2026-11",responses:1,nps:100},{month:"2026-12",responses:1,nps:0}]);
    expect(res.historyCount).toBe(1);
    expect(JSON.stringify(res)).not.toMatch(/sample-1|院A|inert-test-token/);
    const [url,opts]=request.mock.calls[0]!;
    const u=new URL(String(url));
    expect(u.origin).toBe("https://sheets.googleapis.com");
    expect(u.searchParams.getAll("ranges")).toEqual(["'回答'!A1:D20002","'回答'!H1:H20002"]);
    expect(opts).toMatchObject({redirect:"error",cache:"no-store",headers:{Authorization:"Bearer inert-test-token"}});
    expect(opts?.method).toBeUndefined();
  });
  it("keeps old history and does not combine an unreviewed response",async()=>{
    const res=await checkPrivateNpsSource({...input,approvedNewIds:new Set(),request:async()=>json(mockBatch())});
    expect(res).toMatchObject({historyCount:1,unverifiedRows:1,combined:null});
  });
  it("does not move a score to another row when Google trims an empty cell",async()=>{
    const res=await checkPrivateNpsSource({...input,request:async()=>json(mockBatch([...identity,["2026-12-03 11:00:00","s2","a","院A"]],[["おすすめ度"],[],["9"]]))});
    expect(res.combined).toBeNull();
    expect(res.blockers).toContain("source-row-needs-check");
  });
  it.each([401,403,404,500])("keeps access or upstream failure distinct from a zero result (%i)",async status=>{
    await expect(checkPrivateNpsSource({...input,request:async()=>json({error:"raw response that must not leak"},status)})).rejects.toThrow(status===500?"unreachable":"access");
  });
  it("rejects a wrong spreadsheet identity, schema change, or passed-in non-ID",async()=>{
    await expect(checkPrivateNpsSource({...input,request:async()=>json(mockBatch(identity,scores,"wrong"))})).rejects.toThrow("shape");
    await expect(checkPrivateNpsSource({...input,request:async()=>json(mockBatch(identity,[["foreign"],["8"]]))})).rejects.toThrow("shape");
    await expect(checkPrivateNpsSource({...input,spreadsheetId:"https://example.test/",request:async()=>json({})})).rejects.toThrow("configuration");
  });
});
