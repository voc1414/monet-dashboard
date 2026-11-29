import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { publicText, toPublicResult } from "../scripts/verify/compare";
import { META_ACCOUNT, META_TOKEN_EXPIRY, VERIFY_ROW_IDS } from "../scripts/verify/items";
import {
  META_ACCOUNT_ID,
  META_TOKEN_EXPIRES_AT_MS,
  META_TOKEN_WARN_MS,
  accountCountLines,
  adsetNamesFromPage,
  countAccountStores,
  parseCsv,
  sheetStoreNames,
  tokenExpiryStatus,
} from "../scripts/verify/metaAccount";

const WARN_START = META_TOKEN_EXPIRES_AT_MS - META_TOKEN_WARN_MS;

describe("Metaのアカウント照合", () => {
  it("期限の14日前ちょうどから不一致にし、その1ミリ秒前は一致", () => {
    expect(tokenExpiryStatus(new Date(WARN_START - 1))).toBe("match");
    expect(tokenExpiryStatus(new Date(WARN_START))).toBe("mismatch");
    expect(tokenExpiryStatus(new Date("2026-11-29T00:00:00.000Z"))).toBe("match");
    expect(new Date(WARN_START).toISOString()).toBe("2027-01-14T05:06:00.000Z");
  });

  it("短い店名を長い店名に吸わせず、広告セットが無い店は未接続の件数に残す", () => {
    const stores = ["ZZ北", "ZZ北2nd"];
    const adsets = ["モネ/東/ZZ北2nd/集客/直営"];
    expect(countAccountStores(stores, adsets)).toEqual({ linked: 1, unlinked: 1 });
    expect(countAccountStores(["ZZ北2nd"], adsets)).toEqual({ linked: 1, unlinked: 0 });
    expect(countAccountStores(["ZZ北"], ["ZZ北2ndだけ"])).toEqual({ linked: 0, unlinked: 1 });
  });

  it("店舗列だけを店として数え、空欄は数えない", () => {
    const rows = parseCsv('日付,店舗,消化額\n2026-11-01,ZZ北,100\n2026-11-01,,200\n2026-11-02,"ZZ南",300\n');
    expect(sheetStoreNames(rows)).toEqual(["ZZ北", "ZZ南"]);
    expect(sheetStoreNames(parseCsv("日付,消化額\n2026-11-01,100\n"))).toBeNull();
  });

  it("広告セット名以外は捨て、次ページのカーソルだけ残す", () => {
    const page = adsetNamesFromPage({
      data: [{ name: "ZZAD", spend: 99999 }, { id: "1" }],
      paging: { cursors: { after: "CURSOR" }, next: "https://graph.facebook.com/secret" },
    });
    expect(page).toEqual({ names: ["ZZAD"], after: "CURSOR" });
    expect(JSON.stringify(page)).not.toContain("99999");
    expect(JSON.stringify(page)).not.toContain("https://");
  });

  it("公開するJSONと件数ログに、店名・広告名・金額・アカウント番号を出さない", () => {
    const items = VERIFY_ROW_IDS.map((id) => ({
      id,
      status: id === META_ACCOUNT ? ("unconnected" as const) : ("match" as const),
    }));
    const text = publicText(toPublicResult("2026-11-29T00:00:00.000Z", items));
    expect(text).toBeTruthy();
    expect(text).toContain(`"${META_TOKEN_EXPIRY}"`);
    expect(text).toContain('"unconnected"');
    expect(text).not.toContain("ZZ北");
    expect(text).not.toContain("ZZAD");
    expect(text).not.toContain(META_ACCOUNT_ID);
    expect(text).not.toContain("99999");
    const lines = accountCountLines({ status: "unconnected", linked: 3, unlinked: 8 });
    expect(lines).toEqual(["meta.account-stores 3", "meta.account-unlinked 8"]);
    expect(lines.join("\n")).not.toMatch(/ZZ|¥|https?:/);
    expect(accountCountLines({ status: "unconnected", linked: null, unlinked: null })).toEqual([]);
    const source = readFileSync("scripts/verify/metaAccount.ts", "utf8");
    const logs = source.split("\n").filter((line) => line.includes("console.log"));
    expect(logs.length).toBeGreaterThan(0);
    for (const line of logs) {
      expect(line).toMatch(/meta-read-failed (token|sheet|api)/);
      expect(line).not.toMatch(/name|token\}|spend|店舗/);
    }
    const yml = readFileSync(".github/workflows/verify.yml", "utf8");
    expect(yml).not.toMatch(/echo .*META_ACCESS_TOKEN/);
  });
});
