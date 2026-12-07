import { describe, it, expect } from "vitest";
import {
  foldStoreName,
  storeNameFromMaster,
  singleStoreAreas,
  singleStoreAreasFrom,
  singleStoreAreaOverrides,
  masterRegionBases,
  masterRegionBasesFrom,
  datedStoresForAds,
} from "@/lib/storeNameFromMaster";
import { STORE_MASTER } from "@/data/storeMaster";
import { normalizeSalonBoardStore } from "@/hooks/useSalonBoardStylistData";
import { normalizeStoreName as normalizeFankuruStore } from "@/hooks/useFankuruData";
import { normalizeStoreName as normalizeReportStore } from "@/hooks/useMonthlyReport";
import { parseStoreName as parseNpsStore } from "@/hooks/useNpsData";
import { fillRegionAndStore } from "@/hooks/useAdsData";

const NAMES = [
  { name: "堀江院" },
  { name: "堀江院2nd" },
  { name: "本通り院" },
  { name: "春日院" },
  { name: "下伊福院" },
  { name: "姪浜院" },
  { name: "岡本院" },
];

const AREAS = [
  { name: "堀江院", area: "大阪エリア", openedOn: "2023-05-17" },
  { name: "堀江院2nd", area: "大阪エリア", openedOn: "2025-10-28" },
  { name: "楽々園院", area: "広島エリア", openedOn: "2024-12-06" },
  { name: "土橋院", area: "広島エリア", openedOn: "2026-04-25" },
  { name: "本通り院", area: "広島エリア", openedOn: "2026-12-21" },
  { name: "姪浜院", area: "福岡エリア", openedOn: "2025-06-30" },
  { name: "春日院", area: "福岡エリア", openedOn: "2026-11-12" },
  { name: "下伊福院", area: "岡山エリア", openedOn: "2026-09-10" },
  { name: "岡本院", area: "兵庫エリア", openedOn: "2026-09-17" },
  { name: "高崎院", area: "群馬エリア", openedOn: null },
  { name: "芦屋院", area: "兵庫エリア", openedOn: null },
];

const OVERRIDES = { 兵庫エリア: "芦屋院", 群馬エリア: "高崎院" };

describe("店舗一覧からの自動読み替え", () => {
  it("どの対応表にも無い新店でも、渡した店名なら短縮名に落ちる", () => {
    expect(foldStoreName("モネ-monet- 白髪染めと髪質改善のサロン　広島本通り院", NAMES)).toBe("本通り院");
    expect(foldStoreName("monet 広島本通り院", NAMES)).toBe("本通り院");
    expect(foldStoreName("広島本通り院", NAMES)).toBe("本通り院");
    // 旧表記「本通院」（GBP履歴・広告セット名など）も本通り院へ
    expect(foldStoreName("モネ/広島エリア/本通院/集客/FC", NAMES)).toBe("本通り院");
    expect(foldStoreName("monet 広島本通院", NAMES)).toBe("本通り院");
    expect(foldStoreName("福岡春日院", NAMES)).toBe("春日院");
  });

  it("「院」が付かない表記（NPS の「monet 岡本」型）も拾う", () => {
    expect(foldStoreName("monet 春日", NAMES)).toBe("春日院");
  });

  it("長い名前が先に当たる（堀江院2nd を 堀江院 に取られない）", () => {
    expect(foldStoreName("モネ-monet- 白髪染めと髪質改善のサロン 堀江院 2nd", NAMES)).toBe("堀江院2nd");
    expect(foldStoreName("monet 白髪染めと髪質改善のサロン 堀江院【モネ】", NAMES)).toBe("堀江院");
  });

  it("店舗一覧に無い名前は null（勝手な店に寄せない）", () => {
    expect(foldStoreName("monet 本部", NAMES)).toBeNull();
    expect(foldStoreName("", NAMES)).toBeNull();
  });

  it("既存店の読み替えは、対応表か店舗一覧のどちらでも短縮名になる", () => {
    expect(normalizeSalonBoardStore("モネ-monet- 白髪染めと髪質改善のサロン　岡山下伊福院")).toBe("下伊福院");
    expect(normalizeSalonBoardStore("モネ-monet- 白髪染めと髪質改善のサロン 福岡姪浜院")).toBe("姪浜院");
    expect(parseNpsStore("monet 岡本")).toBe("岡本院");
    expect(foldStoreName("モネ-monet- 白髪染めと髪質改善のサロン　岡山下伊福院", NAMES)).toBe("下伊福院");
    expect(foldStoreName("福岡姪浜院", NAMES)).toBe("姪浜院");
    expect(foldStoreName("monet 岡本", NAMES)).toBe("岡本院");
  });

  it("今の写しにある店名は、その店名のまま自分に畳める", () => {
    for (const s of STORE_MASTER) {
      expect(storeNameFromMaster(s.name), s.name).toBe(s.name);
      expect(normalizeReportStore(s.name)).toBe(s.name);
      expect(normalizeFankuruStore(s.name)).toBe(s.name);
    }
    expect(storeNameFromMaster("")).toBeNull();
  });
});

describe("1店舗だけのエリア（広告の店舗欄が空のときの補完）", () => {
  it("開店日がある店だけを数える。上書きが無い兵庫は岡本院、上書きすると芦屋院。群馬は高崎院", () => {
    expect(datedStoresForAds(AREAS).map((s) => s.name)).not.toContain("高崎院");
    expect(datedStoresForAds(AREAS).map((s) => s.name)).toContain("本通り院");
    expect(singleStoreAreasFrom(AREAS, {})).toEqual({ 岡山エリア: "下伊福院", 兵庫エリア: "岡本院" });
    expect(singleStoreAreasFrom(AREAS, OVERRIDES)).toEqual({
      岡山エリア: "下伊福院",
      兵庫エリア: "芦屋院",
      群馬エリア: "高崎院",
    });
    expect(AREAS.filter((s) => s.area === "広島エリア").map((s) => [s.name, s.openedOn])).toEqual([
      ["楽々園院", "2024-12-06"],
      ["土橋院", "2026-04-25"],
      ["本通り院", "2026-12-21"],
    ]);
    expect(singleStoreAreasFrom(AREAS, OVERRIDES)["広島エリア"]).toBeUndefined();
    const today = "2026-11-29";
    expect(AREAS.filter((s) => s.openedOn && s.openedOn <= today && s.area === "広島エリア").map((s) => s.name)).toEqual([
      "楽々園院",
      "土橋院",
    ]);
  });

  it("キャンペーン名のエリアから、渡した対応表の店舗を補う", () => {
    const map = singleStoreAreasFrom(AREAS, OVERRIDES);
    expect(fillRegionAndStore("集客/モネ/岡山/リード/FC", "", "", "", [], map)).toEqual({ region: "岡山エリア", tenpo: "下伊福院" });
    expect(fillRegionAndStore("集客/モネ/大阪/リード/直営", "", "", "", [], map)).toEqual({ region: "大阪エリア", tenpo: "" });
    expect(fillRegionAndStore("集客/モネ/群馬/リード/FC", "", "", "", [], map)).toEqual({ region: "群馬エリア", tenpo: "高崎院" });
    expect(fillRegionAndStore("集客/モネ/兵庫/リード/FC", "", "", "", [], map)).toEqual({ region: "兵庫エリア", tenpo: "芦屋院" });
    expect(fillRegionAndStore("求人/モネ/兵庫/リード/FC", "", "", "", [], map)).toEqual({ region: "兵庫エリア", tenpo: "芦屋院" });
    expect(fillRegionAndStore("求人/モネ/広島/リード/FC", "広島エリア", "", "", [], map).tenpo).toBe("");
    expect(fillRegionAndStore("求人/モネ/福岡/リード/FC", "福岡エリア", "", "", [], map).tenpo).toBe("");
  });

  it("セット名に岡本があれば、兵庫でも岡本院を優先し、エリアの芦屋院上書きより先に使う", () => {
    const map = singleStoreAreasFrom(AREAS, OVERRIDES);
    expect(
      fillRegionAndStore("集客/モネ/兵庫/リード/FC", "", "", "集客/モネ/兵庫/岡本/リード/FC", ["岡本院", "芦屋院"], map),
    ).toEqual({ region: "兵庫エリア", tenpo: "岡本院" });
  });

  it("岡山新店を開店日なしで足しても下伊福院への補完は残り、開店日を入れると岡山は1店舗でなくなる", () => {
    const undated = [...AREAS, { name: "岡山新店", area: "岡山エリア", openedOn: null }];
    expect(singleStoreAreasFrom(undated, OVERRIDES)).toEqual({
      岡山エリア: "下伊福院",
      兵庫エリア: "芦屋院",
      群馬エリア: "高崎院",
    });
    const dated = [...AREAS, { name: "岡山新店", area: "岡山エリア", openedOn: "2027-04-01" }];
    expect(singleStoreAreasFrom(dated, OVERRIDES)["岡山エリア"]).toBeUndefined();
  });

  it("エリア一覧は渡した店から取れる", () => {
    expect(masterRegionBasesFrom(AREAS).sort()).toEqual(["兵庫", "大阪", "岡山", "広島", "福岡", "群馬"].sort());
  });

  it("今の写しの補完は、開店日が1店のエリアと設定の上書きだけを使う", () => {
    const overrides = singleStoreAreaOverrides();
    const byArea = new Map<string, string[]>();
    for (const s of STORE_MASTER) {
      if (!s.openedOn) continue;
      byArea.set(s.area, [...(byArea.get(s.area) || []), s.name]);
    }
    const got = singleStoreAreas();
    const areas = new Set<string>([...byArea.keys(), ...Object.keys(overrides)]);
    for (const area of areas) {
      if (overrides[area]) expect(got[area]).toBe(overrides[area]);
      else if ((byArea.get(area) || []).length === 1) expect(got[area]).toBe(byArea.get(area)![0]);
      else expect(got[area]).toBeUndefined();
    }
    for (const area of Object.keys(got)) expect(areas.has(area)).toBe(true);
    expect(masterRegionBases().sort()).toEqual(masterRegionBasesFrom(STORE_MASTER).sort());
  });
});
