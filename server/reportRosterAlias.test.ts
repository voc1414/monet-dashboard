import { describe, expect, it } from "vitest";
import { resolveReportRosterName } from "../client/src/lib/stylistAlias";
import { buildNoReportRows } from "../client/src/lib/adminNpsRows";

const staff = {name:"小野花子", store:"東店", displayName:"小野 花子", kana:"おの はなこ", status:"active"};
describe("monthly report roster match", () => {
  it("links the two full-name tokens in either order within the same store", () => {
    expect(resolveReportRosterName("ＯＮＯ", " Hanako Ono ", "東店", [staff])).toBe("小野花子");
    expect(resolveReportRosterName("ono", "Ono Hanako", "東店", [staff])).toBe("小野花子");
  });
  it("does not consume another store or a missing or incompatible name", () => {
    expect(resolveReportRosterName("Ono", "Hanako Ono", "西店", [staff])).toBeUndefined();
    expect(resolveReportRosterName("Ono", "", "東店", [staff])).toBeUndefined();
    expect(resolveReportRosterName("Ono", "Keiko Ono", "東店", [staff])).toBeUndefined();
  });
  it("leaves ambiguous names and retired matches untouched", () => {
    expect(resolveReportRosterName("Ono", "Hanako Ono", "東店", [staff, {...staff, name:"小野華子"}])).toBeUndefined();
    expect(resolveReportRosterName("Ono", "Hanako Ono", "東店", [{...staff,status:"retired"}])).toBeUndefined();
  });
  it("preserves existing display aliases and avoids a conflict with someone else", () => {
    const display = {...staff,displayName:"Ono"};
    expect(resolveReportRosterName("Ono", "Hanako Ono", "東店", [display])).toBeUndefined();
    const other = {...staff,name:"田中玲奈",displayName:"Ono",kana:"たなか れな"};
    expect(resolveReportRosterName("Ono", "Hanako Ono", "東店", [staff,other])).toBeUndefined();
  });
  it("keeps the report sales intact and removes only the same-store unsubmitted placeholder", () => {
    const row = {name:"Ono",storeNormalized:"東店",totalSales:100};
    const nps = [{staff:"小野花子",storeShort:"東店"},{staff:"小野花子",storeShort:"西店"}];
    const name = resolveReportRosterName(row.name,"Hanako Ono",row.storeNormalized,[staff]);
    const repaired = {...row,name: name ?? row.name};
    expect(buildNoReportRows(nps,[row])).toHaveLength(2);
    expect(buildNoReportRows(nps,[repaired])).toEqual([{name:"小野花子",store:"西店"}]);
    expect(repaired.totalSales).toBe(100);
  });
});
