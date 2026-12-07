import { describe, it, expect } from "vitest";
import { STORE_MASTER, openedAreaStores, type StoreMasterEntry } from "@/data/storeMaster";
import { openedAreaStoresFrom } from "@/lib/openedAreaStores";

const FIXTURE: StoreMasterEntry[] = [
  { name: "堀江院", area: "大阪エリア", openedOn: "2023-05-17", seats: 3, idealStaff: null, idealPart: null },
  { name: "楽々園院", area: "広島エリア", openedOn: "2024-12-06", seats: 4, idealStaff: null, idealPart: null },
  { name: "姪浜院", area: "福岡エリア", openedOn: "2025-06-30", seats: 4, idealStaff: null, idealPart: null },
  { name: "堀江院2nd", area: "大阪エリア", openedOn: "2025-10-28", seats: 6, idealStaff: null, idealPart: null },
  { name: "福島院", area: "大阪エリア", openedOn: "2026-02-18", seats: 5, idealStaff: null, idealPart: null },
  { name: "高槻院", area: "大阪エリア", openedOn: "2026-02-18", seats: 4, idealStaff: null, idealPart: null },
  { name: "土橋院", area: "広島エリア", openedOn: "2026-04-25", seats: 4, idealStaff: null, idealPart: null },
  { name: "下伊福院", area: "岡山エリア", openedOn: "2026-09-10", seats: 4, idealStaff: null, idealPart: null },
  { name: "岡本院", area: "兵庫エリア", openedOn: "2026-09-17", seats: null, idealStaff: null, idealPart: null },
  { name: "春日院", area: "福岡エリア", openedOn: "2026-11-12", seats: 4, idealStaff: null, idealPart: null },
  { name: "本通り院", area: "広島エリア", openedOn: "2026-12-21", seats: 4, idealStaff: null, idealPart: null },
  { name: "高崎院", area: "群馬エリア", openedOn: null, seats: 4, idealStaff: null, idealPart: null },
  { name: "岡山新店", area: "岡山エリア", openedOn: null, seats: 4, idealStaff: null, idealPart: null },
];

describe("店舗マスタ（開店日で営業中の店を分ける）", () => {
  it("店名は空でなく重複しない。開店日・席数・理想の形が揃っている", () => {
    const names = STORE_MASTER.map((s) => s.name);
    expect(new Set(names).size).toBe(names.length);
    for (const s of STORE_MASTER) {
      expect(s.name.trim()).not.toBe("");
      expect(s.area.endsWith("エリア")).toBe(true);
      expect(s.openedOn === null || /^\d{4}-\d{2}-\d{2}$/.test(s.openedOn)).toBe(true);
      expect(s.seats === null || (Number.isInteger(s.seats) && s.seats >= 0)).toBe(true);
      expect(s.idealStaff === null || Number.isInteger(s.idealStaff)).toBe(true);
      expect(s.idealPart === null || Number.isInteger(s.idealPart)).toBe(true);
    }
  });

  it("開店日が未定の店は営業中の一覧に出さない", () => {
    const areas = openedAreaStoresFrom(FIXTURE, "2026-08-20");
    const names = areas.flatMap((a) => a.stores);
    expect(names).toHaveLength(7);
    expect(names).not.toContain("下伊福院");
    expect(names).not.toContain("岡本院");
    expect(names).not.toContain("岡山新店");
    expect(names).not.toContain("高崎院");
  });

  it("下伊福院は開店日 2026-09-10 から岡山エリアとして並ぶ", () => {
    expect(openedAreaStoresFrom(FIXTURE, "2026-09-09").flatMap((a) => a.stores)).not.toContain("下伊福院");
    const areas = openedAreaStoresFrom(FIXTURE, "2026-09-10");
    expect(areas.flatMap((a) => a.stores)).toContain("下伊福院");
    expect(areas.find((a) => a.area === "岡山エリア")?.stores).toEqual(["下伊福院"]);
  });

  it("開店日を過ぎた店は自動で並ぶ（コード修正が要らない）", () => {
    expect(openedAreaStoresFrom(FIXTURE, "2026-04-24").flatMap((a) => a.stores)).not.toContain("土橋院");
    expect(openedAreaStoresFrom(FIXTURE, "2026-04-25").flatMap((a) => a.stores)).toContain("土橋院");
  });

  it("エリアは最初に開店した日の順に並ぶ", () => {
    const areas = openedAreaStoresFrom(FIXTURE, "2026-08-20").map((a) => a.area);
    expect(areas).toEqual(["大阪エリア", "広島エリア", "福岡エリア"]);
  });

  it("開店前の1号店しかない時点では、そのエリアだけが出る", () => {
    expect(openedAreaStoresFrom(FIXTURE, "2023-06-01")).toEqual([{ area: "大阪エリア", stores: ["堀江院"] }]);
  });

  it("今の写しの営業中一覧は、開店日が指定日以前の店と一致し、未定の店は出ない", () => {
    const today = "2026-11-29";
    const got = openedAreaStores(today);
    expect(got).toEqual(openedAreaStoresFrom(STORE_MASTER, today));
    const opened = STORE_MASTER.filter((s) => s.openedOn && s.openedOn <= today)
      .slice()
      .sort((a, b) => (a.openedOn || "").localeCompare(b.openedOn || ""));
    expect(got.flatMap((a) => a.stores).sort()).toEqual(opened.map((s) => s.name).sort());
    for (const s of STORE_MASTER) {
      if (!s.openedOn) expect(got.flatMap((a) => a.stores)).not.toContain(s.name);
    }
    const firstByArea = new Map<string, string>();
    for (const s of opened) if (!firstByArea.has(s.area)) firstByArea.set(s.area, s.openedOn!);
    const areaOrder = [...firstByArea.entries()].sort((a, b) => a[1].localeCompare(b[1])).map(([area]) => area);
    expect(got.map((a) => a.area)).toEqual(areaOrder);
  });
});
