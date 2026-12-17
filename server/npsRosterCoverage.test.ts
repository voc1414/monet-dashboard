import { expect, it } from "vitest";
import { unmatchedNpsRoster } from "../client/src/lib/npsRosterCoverage";

const active = { status: "active" as const, retiredMonth: null };
const row = (staff: string, storeShort: string, date = "2026-11-05") => ({ staff, storeShort, date });
it("cannot be satisfied by the same name in a different store", () => {
  expect(unmatchedNpsRoster([row("Hana","A"),row("Hana","B"),row("Hana","A")], [], [
    { name: "花野 一花", displayName: "Hana", store: "B", ...active },
  ])).toEqual([{name:"Hana",store:"A"}]);
});
it("uses transfer dates and a same-month report without assuming historic placement", () => {
  expect(unmatchedNpsRoster([
    row("Hana","A","2026/10/20"),row("Hana","A"),row("Hana","B"),row("Mio","A"),row("Ren","A"),
  ], [{name:"澪",nickname:"Mio",storeNormalized:"A",reportMonth:"2026-11"},
      {name:"Ren",storeNormalized:"A",reportMonth:"2026-10"}], [
    { name: "花野 一花", displayName: "Hana", store: "B", storeHistory: "A 〜2026-10 / B 2026-11〜", ...active },
  ])).toEqual([{name:"Hana",store:"A"},{name:"Ren",store:"A"}]);
});
it("counts both stores in a month with a mid-month transfer", () => {
  expect(unmatchedNpsRoster([row("Hana","A","2026-12-05"),row("Hana","B","2026-12-20"),row("Hana","A","2027-01-05")], [], [
    { name: "花野 一花", displayName: "Hana", store: "B", storeHistory: "A 〜2026-12-11 / B 2026-12-12〜", ...active },
  ])).toEqual([{name:"Hana",store:"A"}]);
});
