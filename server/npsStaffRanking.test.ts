import { expect, it } from "vitest";
import { rankNpsStaff } from "../client/src/lib/npsStaffRanking";

it("ranks by NPS, preserves ties and never mixes stores", () => {
  const r = (staff: string, npsScore: number, storeShort = "A") => ({ staff, npsScore, storeShort });
  const ranked = rankNpsStaff([
    r("Hana", 10), r("hana", 9), r("Mio", 10), r("Hana", 0, "B"),
    r("Ren", 7), r("選択しない", 10), r("", 10), r("Invalid", 11),
  ]);
  expect(ranked.map(x => [x.name, x.store, x.count, x.score, x.rank])).toEqual([
    ["Hana", "A", 2, 100, 1], ["Mio", "A", 1, 100, 1],
    ["Ren", "A", 1, 0, 3], ["Hana", "B", 1, -100, 4],
  ]);
});
