import { describe, expect, it } from "vitest";
import { buildReportTransferNameResolver } from "../client/src/lib/stylistAlias";
import { buildNoReportRows } from "../client/src/lib/adminNpsRows";

const ids = {lineUserId: "U" + "a".repeat(32), sourceAnswererId: "12345"};
const staff = {name:"青木はなこ", displayName:"青木 花子", kana:"あおき はなこ", store:"東店", status:"active"};
const now = {...ids, reportMonth:"2026-11",storeNormalized:"東店",name:"Aoki"};
const first = {...ids,reportMonth:"2026-09",storeNormalized:"西店",name:"青木花子"};
const second = {...first,reportMonth:"2026-10"};
describe("prior verified reports after a staff transfer", () => {
  it("uses two previous months, retaining the existing store/month history", () => {
    const resolve = buildReportTransferNameResolver([first, second, now],[staff]);
    expect(resolve(now)).toBe("青木 花子");
    expect(resolve(first)).toBeUndefined();
    expect(first.storeNormalized).toBe("西店");
    expect(buildNoReportRows([{staff:"青木花子",storeShort:"東店"}],[{...now,name:resolve(now)!}])).toEqual([]);
  });
  it("requires the same two IDs and two different past months", () => {
    expect(buildReportTransferNameResolver([first,{...second,sourceAnswererId:"55555"}],[staff])(now)).toBeUndefined();
    expect(buildReportTransferNameResolver([first,{...second,lineUserId:"U"+"b".repeat(32)}],[staff])(now)).toBeUndefined();
    expect(buildReportTransferNameResolver([first,first],[staff])(now)).toBeUndefined();
    expect(buildReportTransferNameResolver([first,{...second,reportMonth:"2026-12"}],[staff])(now)).toBeUndefined();
  });
  it("rejects ambiguous surnames, official aliases, retired entries and conflicting prior full names", () => {
    const r = [first,second];
    expect(buildReportTransferNameResolver(r,[staff,{...staff,name:"青木里奈",displayName:"青木 里奈",kana:"あおき りな"}])(now)).toBeUndefined();
    expect(buildReportTransferNameResolver(r,[{...staff,displayName:"Aoki"}])(now)).toBeUndefined();
    expect(buildReportTransferNameResolver(r,[{...staff,status:"retired"}])(now)).toBeUndefined();
    expect(buildReportTransferNameResolver([...r,{...first,name:"田中花子"}],[staff])(now)).toBeUndefined();
  });
});
