import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { indexPublishedStaff, publishedStaffFromMirror, resolveStaffEmployment, staffIdentityKey } from "../scripts/lib/staffEmployment.mjs";
import { isHiddenRetiredReportRow, isRetiredInRoster, setRetiredStaffMap } from "../client/src/lib/newBadge";

it("uses confirmed retirement, validates dates, and retains an earlier decision for a conflict", () => {
  expect(resolveStaffEmployment("退職", "退職", "", null)).toEqual({status:"retired",retiredMonth:null,conflict:false});
  expect(resolveStaffEmployment("退職", "", "2026-13", null).retiredMonth).toBeNull();
  expect(resolveStaffEmployment("退職", "入社済", "2026-10", null).status).toBeNull();
  expect(resolveStaffEmployment("入社済", "退職", "2026-10", {status:"retired",retiredMonth:"2026-09"}))
    .toEqual({status:"retired",retiredMonth:"2026-09",conflict:true});
});

it("loads the generated mirror and refuses ambiguous identity", () => {
  const rows = publishedStaffFromMirror(readFileSync("client/src/data/staffMaster.ts","utf8"));
  expect(rows.length).toBeGreaterThan(40);
  const key = staffIdentityKey(rows[0].name, rows[0].store);
  expect(indexPublishedStaff(rows).get(key)?.status).toBe(rows[0].status);
  expect(indexPublishedStaff([rows[0], rows[0]]).get(key)).toBeNull();
});

it("retired with no month: hidden in current roster and all-period, retained in monthly history", () => {
  setRetiredStaffMap(new Map([["架空花子|姪浜院", {status:"retired",retiredMonth:null}]]));
  try {
    expect(isRetiredInRoster("架空 花子","姪浜院")).toBe(true);
    expect(isHiddenRetiredReportRow("架空 花子","姪浜院","2026-11","all")).toBe(true);
    expect(isHiddenRetiredReportRow("架空 花子","姪浜院","2026-11",["2026-11"])).toBe(false);
  } finally { setRetiredStaffMap(null); }
});
