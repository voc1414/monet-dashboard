import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fancrewTotals, FANCREW_ITEM_IDS, foldFancrewStore } from "../scripts/verify/independentFancrew";
import { VERIFY_ROW_IDS } from "../scripts/verify/items";

describe("ファンくるの別計算", () => {
  it("画面の関数を読まず、本番の照合にも入らない", () => {
    const src = readFileSync("scripts/verify/independentFancrew.ts", "utf8");
    expect(src).not.toMatch(/from ["']@\//);
    expect(src).not.toMatch(/useFankuruData/);
    expect(readFileSync("scripts/verify/evaluate.ts", "utf8")).not.toContain("independentFancrew");
    expect(readFileSync("scripts/verify/run.ts", "utf8")).not.toContain("independentFancrew");
    expect(VERIFY_ROW_IDS).toHaveLength(99);
    expect(FANCREW_ITEM_IDS).toHaveLength(9);
  });

  it("店舗を畳み、同じファイルは1件にする", () => {
    const csv = [
      "店舗名,年月,日付,ファイル名,表示名,driveFileId,previewUrl,viewUrl,担当者",
      "大阪堀江院,2026-01,2026/01/02,a.pdf,表示,file-1,p,v,担当A",
      "大阪堀江院,2026-01,2026/01/03,b.pdf,表示,file-1,p,v,担当B",
      "短い,2026-02,2026/02/01,c.pdf,表示,file-2,p,v,",
    ].join("\n");
    expect(foldFancrewStore("大阪堀江院")).toBe("堀江院");
    const got = fancrewTotals(csv);
    expect(got.bodyRows).toBe(3);
    expect(got.kept).toBe(2);
    expect(got.droppedDupes).toBe(1);
    expect(got.fallbackHits).toBe(2);
    expect(got.emptyAssignee).toBe(1);
    expect(got.withFile).toBe(3);
    expect(got.stores).toBe(2);
  });
});
