import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { proratedMonthlyFee } from "../client/src/lib/storeOpening";
import { diagnosisTotals } from "../scripts/verify/catalog/manual";
import { hpbFee } from "../scripts/verify/catalog/hpbFee";
import { CATALOG_IDS, catalogItems } from "../scripts/verify/catalog";
import { blankProbe } from "../scripts/verify/catalog/probe";
import { one } from "../scripts/verify/catalog/item";
import { MAC_IDS } from "../scripts/verify/catalog/mac";
import { META_IDS } from "../scripts/verify/catalog/meta";
import { latestMonetDate, SHEET_IDS } from "../scripts/verify/catalog/sheet";
import { publicText, toPublicResult } from "../scripts/verify/compare";
import { VERIFY_ROW_IDS } from "../scripts/verify/items";
import { parseVerifyFile } from "../client/src/lib/verifyFreshness";

describe("スプレッドシート由来の項目", () => {
  it("画面の値は完全一致だけを一致にし、幅は広げない", () => {
    expect(one("AF1", true, ["2026-11-28"], ["2026-11-28"]).status).toBe("match");
    expect(one("AF1", true, ["2026-11-28"], ["2026-11-28T00:00:00"]).status).toBe("mismatch");
    expect(one("A4", true, ["1", "2"], ["2", "1"]).status).toBe("match");
    expect(one("A4", true, ["1", "2"], ["1"]).status).toBe("mismatch");
    expect(one("A4", true, null, ["1"]).status).toBe("nodata");
    expect(one("A4", false, ["1"], ["1"]).status).toBe("unconnected");
    expect(latestMonetDate("日付,店舗\n2026-11-01,S\n2026-11-28,S\n")).toBe("2026-11-28");
  });

  it("シートが読めなければ未接続、読めても画面が無ければデータなし。推測で一致にしない", () => {
    const closed = catalogItems(blankProbe());
    expect(closed.map((item) => item.id)).toEqual([...CATALOG_IDS]);
    expect(closed.every((item) => item.status === "unconnected")).toBe(true);
    const open = catalogItems(blankProbe({ lmessage: true, counseling: true, monet: true }));
    expect(open.filter((item) => (SHEET_IDS as readonly string[]).includes(item.id)).every((item) => item.status === "nodata")).toBe(true);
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
    const text = publicText(toPublicResult("2026-11-29T00:00:00.000Z", items), [...VERIFY_ROW_IDS, ...CATALOG_IDS]);
    expect(text).toBeTruthy();
    expect(text).toContain('"A4"');
    expect(text).toContain('"unconnected"');
    expect(text).not.toMatch(/[¥￥]|https?:|ZZ店|99999/);
    expect(parseVerifyFile({ checkedAt: "2026-11-29T00:00:00.000Z", items: [{ id: "COs2", status: "nodata" }] })?.items[0].id).toBe("COs2");
    expect(parseVerifyFile({ checkedAt: "2026-11-29T00:00:00.000Z", items: [{ id: "SDt14", status: "unconnected" }] })?.items[0].status).toBe("unconnected");
  });

  it("Meta項目はAPIが読めなければ未接続で、トークンがあっても値を見ずに一致にしない", () => {
    const closed = catalogItems(blankProbe());
    for (const id of META_IDS) expect(closed.find((item) => item.id === id)?.status).toBe("unconnected");
    const open = catalogItems(blankProbe({ metaApi: true, monet: true }));
    for (const id of META_IDS) expect(open.find((item) => item.id === id)?.status).toBe("nodata");
    const text = publicText(
      toPublicResult("2026-11-29T00:00:00.000Z", [
        ...VERIFY_ROW_IDS.map((id) => ({ id, status: "nodata" as const })),
        ...closed,
      ]),
      [...VERIFY_ROW_IDS, ...CATALOG_IDS],
    );
    expect(text).toBeTruthy();
    expect(text).not.toContain("1546811782844907");
    const dated = catalogItems(blankProbe({
      metaApi: true,
      monet: true,
      csv: { monet: "日付\n2026-11-28,S\n" },
      screen: { AF1: ["2026-11-28"] },
    }));
    expect(dated.find((item) => item.id === "AF1")?.status).toBe("match");
    const drifted = catalogItems(blankProbe({
      metaApi: true,
      monet: true,
      csv: { monet: "日付\n2026-11-28,S\n" },
      screen: { AF1: ["2026-11-27"] },
    }));
    expect(drifted.find((item) => item.id === "AF1")?.status).toBe("mismatch");
  });

  it("Mac mini由来はサロンボードのシートが読めなければ未接続", () => {
    const closed = catalogItems(blankProbe());
    for (const id of MAC_IDS) expect(closed.find((item) => item.id === id)?.status).toBe("unconnected");
    const open = catalogItems(blankProbe({ salon: true }));
    for (const id of MAC_IDS) expect(open.find((item) => item.id === id)?.status).toBe("nodata");
    expect(MAC_IDS).toHaveLength(29);
  });

  it("NPS・ファンくる・報告書・強化シート・計算は、必要なシートが無いと未接続", () => {
    const closed = catalogItems(blankProbe());
    expect(closed.find((item) => item.id === "H6")?.status).toBe("unconnected");
    expect(closed.find((item) => item.id === "N4")?.status).toBe("unconnected");
    expect(closed.find((item) => item.id === "SL7")?.status).toBe("unconnected");
    const nps = catalogItems(blankProbe({ nps: true }));
    expect(nps.find((item) => item.id === "H6")?.status).toBe("nodata");
    expect(nps.find((item) => item.id === "SDt8")?.status).toBe("unconnected");
    const both = catalogItems(blankProbe({ nps: true, fankuru: true }));
    expect(both.find((item) => item.id === "SDt8")?.status).toBe("nodata");
    expect(both.find((item) => item.id === "SD9")?.status).toBe("nodata");
    const report = catalogItems(blankProbe({ report: true, boost: true, lmessage: true }));
    expect(report.find((item) => item.id === "N1")?.status).toBe("nodata");
    expect(report.find((item) => item.id === "N4")?.status).toBe("nodata");
    expect(report.find((item) => item.id === "A5")?.status).toBe("nodata");
    expect(report.find((item) => item.id === "K1")?.status).toBe("unconnected");
  });

  it("手作業13項目はファイルが無いと未接続で、128項目が一度ずつ並ぶ", () => {
    const closed = catalogItems(blankProbe());
    expect(closed.find((item) => item.id === "D1")?.status).toBe("unconnected");
    expect(closed.find((item) => item.id === "A3")?.status).toBe("unconnected");
    const open = catalogItems(blankProbe({ manual: true }));
    expect(open.find((item) => item.id === "D12")?.status).toBe("nodata");
    expect(open.find((item) => item.id === "A3")?.status).toBe("nodata");
    expect(diagnosisTotals("totals: { spendYen: 1000, leads: 2, lineReg: 1, costPerRegYen: 1000, regRatePct: 50 }")).toEqual(["¥1,000", "2", "1", "¥1,000", "50%"]);
    expect(catalogItems(blankProbe({ manual: true, screen: { D12: ["¥1,000", "2", "1", "¥1,000", "50%"] } })).find((item) => item.id === "D12")?.status).not.toBe("match");
    expect(hpbFee(55000, "2026-10-01", "2026-10-31", "")).toBe(55000);
    expect(hpbFee(55000, "2026-10-29", "2026-11-27", "2026-11")).toBe(proratedMonthlyFee(55000, "2026-10-29", "2026-11-27", "2026-11"));
    const notion = ["H1", "G1", "G2", "G3", "G4", "G5", "T1", "T2", "T3", "T4", "T5"];
    const all = [...notion, ...CATALOG_IDS];
    expect(all).toHaveLength(128);
    expect(new Set(all).size).toBe(128);
    const text = publicText(
      toPublicResult("2026-11-29T00:00:00.000Z", [
        ...VERIFY_ROW_IDS.map((id) => ({ id, status: "nodata" as const })),
        ...closed,
      ]),
      [...VERIFY_ROW_IDS, ...CATALOG_IDS],
    );
    expect(text).toBeTruthy();
    expect(text).not.toMatch(/院|55000|1546811782844907/);
    for (const file of readdirSync("scripts/verify/catalog")) {
      expect(readFileSync(`scripts/verify/catalog/${file}`, "utf8")).not.toMatch(/春日院|口コミ本文/);
    }
  });
});
