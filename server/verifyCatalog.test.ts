import { describe, expect, it } from "vitest";
import { catalogItems } from "../scripts/verify/catalog";
import { blankProbe } from "../scripts/verify/catalog/probe";
import { SHEET_IDS } from "../scripts/verify/catalog/sheet";
import { publicText, toPublicResult } from "../scripts/verify/compare";
import { VERIFY_ROW_IDS } from "../scripts/verify/items";
import { parseVerifyFile } from "../client/src/lib/verifyFreshness";

describe("スプレッドシート由来の項目", () => {
  it("シートが読めなければ未接続、読めても画面が無ければデータなし。推測で一致にしない", () => {
    const closed = catalogItems(blankProbe());
    expect(closed.map((item) => item.id)).toEqual([...SHEET_IDS]);
    expect(closed.every((item) => item.status === "unconnected")).toBe(true);
    const open = catalogItems(blankProbe({ lmessage: true, counseling: true, monet: true }));
    expect(open.every((item) => item.status === "nodata")).toBe(true);
    const partial = catalogItems(blankProbe({ lmessage: true }));
    expect(partial.find((item) => item.id === "A4")?.status).toBe("nodata");
    expect(partial.find((item) => item.id === "AF2")?.status).toBe("unconnected");
    expect(partial.find((item) => item.id === "CO1")?.status).toBe("unconnected");
  });

  it("公開JSONには項目IDと状態だけが出る", () => {
    const items = [
      ...VERIFY_ROW_IDS.map((id) => ({ id, status: "nodata" as const })),
      ...catalogItems(blankProbe()),
    ];
    const text = publicText(toPublicResult("2026-11-29T00:00:00.000Z", items), [...VERIFY_ROW_IDS, ...SHEET_IDS]);
    expect(text).toBeTruthy();
    expect(text).toContain('"A4"');
    expect(text).toContain('"unconnected"');
    expect(text).not.toMatch(/[¥￥]|https?:|ZZ店|99999/);
    expect(parseVerifyFile({ checkedAt: "2026-11-29T00:00:00.000Z", items: [{ id: "COs2", status: "nodata" }] })?.items[0].id).toBe("COs2");
    expect(parseVerifyFile({ checkedAt: "2026-11-29T00:00:00.000Z", items: [{ id: "SDt14", status: "unconnected" }] })?.items[0].status).toBe("unconnected");
  });
});
