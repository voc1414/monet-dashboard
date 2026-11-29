import { describe, it, expect } from "vitest";
import { storeNameFromMaster, singleStoreAreas, singleStoreAreasFrom, masterRegionBases } from "@/lib/storeNameFromMaster";
import { STORE_MASTER } from "@/data/storeMaster";
import { normalizeSalonBoardStore } from "@/hooks/useSalonBoardStylistData";
import { normalizeStoreName as normalizeFankuruStore } from "@/hooks/useFankuruData";
import { normalizeStoreName as normalizeReportStore } from "@/hooks/useMonthlyReport";
import { parseStoreName as parseNpsStore } from "@/hooks/useNpsData";
import { fillRegionAndStore } from "@/hooks/useAdsData";

/**
 * 新店のたびに各データ源の対応表へ手で書き足さなくても、Notion の店舗一覧に
 * 登録してあれば短縮名に畳めることを固定する（2026-09-25 新設）。
 *
 * 本通院・春日院は店舗一覧にはあるが、どの対応表にも書いていない店＝
 * 「次に開く新店」の代わりとして使う。表記は既存店の実データの書式に合わせた。
 */
describe("店舗一覧からの自動読み替え", () => {
  it("どの対応表にも無い新店でも、4つのデータ源すべてで短縮名に落ちる", () => {
    expect(normalizeSalonBoardStore("モネ-monet- 白髪染めと髪質改善のサロン　広島本通院")).toBe("本通院");
    expect(parseNpsStore("monet 広島本通院")).toBe("本通院");
    expect(normalizeReportStore("広島本通院")).toBe("本通院");
    expect(normalizeFankuruStore("福岡春日院")).toBe("春日院");
  });

  it("「院」が付かない表記（NPS の「monet 岡本」型）も拾う", () => {
    expect(storeNameFromMaster("monet 春日")).toBe("春日院");
  });

  it("長い名前が先に当たる（堀江院2nd を 堀江院 に取られない）", () => {
    expect(storeNameFromMaster("モネ-monet- 白髪染めと髪質改善のサロン 堀江院 2nd")).toBe("堀江院2nd");
    expect(storeNameFromMaster("monet 白髪染めと髪質改善のサロン 堀江院【モネ】")).toBe("堀江院");
  });

  it("店舗一覧に無い名前は null（勝手な店に寄せない）", () => {
    expect(storeNameFromMaster("monet 本部")).toBeNull();
    expect(storeNameFromMaster("")).toBeNull();
  });

  it("既存店の読み替えは今までどおり", () => {
    expect(normalizeSalonBoardStore("モネ-monet- 白髪染めと髪質改善のサロン　岡山下伊福院")).toBe("下伊福院");
    expect(normalizeSalonBoardStore("モネ-monet- 白髪染めと髪質改善のサロン 福岡姪浜院")).toBe("姪浜院");
    expect(parseNpsStore("monet 岡本")).toBe("岡本院");
  });
});

describe("1店舗だけのエリア（広告の店舗欄が空のときの補完）", () => {
  it("開店日がある店だけを数える。岡山は下伊福院のまま。兵庫は芦屋院、群馬は高崎院（開店日が空でも設定で補完）", () => {
    // 2026-11-29 林さん「広告は開店日がある店だけで数える」
    // 同日「OPEN予定の芦屋院に入れる」「群馬は高崎院のこと。高崎院にまとめて」
    // 岡山: 下伊福院だけ（開店日あり）→ 補完する（今までどおり）
    // 兵庫: 岡本院だけが開店日ありだが、上書きで芦屋院。岡本院には入れない
    // 群馬: 高崎院は開店日が空。上書きで高崎院
    // 広島: 楽々園院・土橋院・本通院（未来日）が開店日あり → 複数なので補完しない
    expect(singleStoreAreas()).toEqual({ 岡山エリア: "下伊福院", 兵庫エリア: "芦屋院", 群馬エリア: "高崎院" });
  });

  it("本通院は開店日が未来でも「開店日がある」ので数え、広島は1店舗にならない", () => {
    const hiroshima = STORE_MASTER.filter((s) => s.area === "広島エリア");
    expect(hiroshima.map((s) => [s.name, s.openedOn])).toEqual([
      ["楽々園院", "2024-12-06"],
      ["土橋院", "2026-04-25"],
      ["本通院", "2026-12-21"],
    ]);
    expect(singleStoreAreas()["広島エリア"]).toBeUndefined();
    const today = "2026-11-29";
    const alreadyOpen = STORE_MASTER.filter((s) => s.openedOn && s.openedOn <= today);
    expect(alreadyOpen.filter((s) => s.area === "広島エリア").map((s) => s.name)).toEqual(["楽々園院", "土橋院"]);
  });

  it("キャンペーン名のエリアから店舗を補う。岡山は下伊福院のまま、群馬は高崎院、兵庫は芦屋院", () => {
    expect(fillRegionAndStore("集客/モネ/岡山/リード/FC", "", "")).toEqual({ region: "岡山エリア", tenpo: "下伊福院" });
    expect(fillRegionAndStore("集客/モネ/大阪/リード/直営", "", "")).toEqual({ region: "大阪エリア", tenpo: "" });
    expect(fillRegionAndStore("集客/モネ/群馬/リード/FC", "", "")).toEqual({ region: "群馬エリア", tenpo: "高崎院" });
    expect(fillRegionAndStore("集客/モネ/兵庫/リード/FC", "", "")).toEqual({ region: "兵庫エリア", tenpo: "芦屋院" });
    expect(fillRegionAndStore("求人/モネ/兵庫/リード/FC", "", "")).toEqual({ region: "兵庫エリア", tenpo: "芦屋院" });
    expect(fillRegionAndStore("求人/モネ/広島/リード/FC", "広島エリア", "").tenpo).toBe("");
    expect(fillRegionAndStore("求人/モネ/福岡/リード/FC", "福岡エリア", "").tenpo).toBe("");
  });

  it("セット名に岡本があれば、兵庫でも岡本院を優先し、エリアの芦屋院上書きより先に使う", () => {
    expect(
      fillRegionAndStore("集客/モネ/兵庫/リード/FC", "", "", "集客/モネ/兵庫/岡本/リード/FC", ["岡本院", "芦屋院"])
    ).toEqual({ region: "兵庫エリア", tenpo: "岡本院" });
  });

  it("上書きを外すと兵庫は岡本院になる。設定があるときは芦屋院", () => {
    expect(singleStoreAreasFrom(STORE_MASTER, {})).toEqual({ 岡山エリア: "下伊福院", 兵庫エリア: "岡本院" });
    expect(singleStoreAreasFrom(STORE_MASTER, { 兵庫エリア: "芦屋院" })).toEqual({ 岡山エリア: "下伊福院", 兵庫エリア: "芦屋院" });
  });

  it("岡山新店を開店日なしで足しても、下伊福院への補完は残る", () => {
    const withOkayama = [
      ...STORE_MASTER,
      { name: "岡山新店", area: "岡山エリア", openedOn: null },
    ];
    expect(singleStoreAreasFrom(withOkayama)).toEqual({ 岡山エリア: "下伊福院", 兵庫エリア: "芦屋院", 群馬エリア: "高崎院" });
  });

  it("エリア一覧は店舗一覧から取れる", () => {
    expect(masterRegionBases().sort()).toEqual(["兵庫", "大阪", "岡山", "広島", "福岡", "群馬"].sort());
  });
});
