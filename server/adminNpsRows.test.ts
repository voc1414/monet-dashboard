import { describe, it, expect, vi } from "vitest";
import { buildNoReportRows, npsKeysOf, isCurrentYearMonth } from "../client/src/lib/adminNpsRows";
import { npsStaffKey } from "../client/src/lib/npsStaffMatch";

// 管理者向けスタッフ一覧：月末報告書が無くてもNPS回答がある人を本表に出す（2026-11-30 林さん指示）
const nps = (staff: string, storeShort: string) => ({ staff, storeShort });
const rep = (name: string, storeNormalized: string) => ({ name, storeNormalized });

// These tests verify list composition, independent of live staff changes.
vi.mock("@/lib/newBadge", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/newBadge")>();
  const retired = new Set(["退職テストA|堀江院2nd", "退職テストB|堀江院2nd", "同名テスト|堀江院"]);
  return { ...actual, isRetiredInRoster: (name: string, store: string) => retired.has(name + "|" + store) };
});

describe("buildNoReportRows", () => {
  it("報告書の行に当たらないNPS名だけを1人1行で返す（同じ人の複数回答は1行）", () => {
    const rows = buildNoReportRows(
      [nps("退職テストA", "堀江院2nd"), nps("退職テストA", "堀江院2nd"), nps("在籍テストB", "堀江院2nd"), nps("在籍テストA", "堀江院2nd")],
      [rep("在籍テストB", "堀江院2nd")]
    );
    expect(rows).toEqual([{ name: "在籍テストA", store: "堀江院2nd" }]);
  });

  it("退職者は出さない：退職月が空欄でも、退職月がある人でも（どの期間でも同じ判定）", () => {
    const rows = buildNoReportRows(
      [nps("退職テストA", "堀江院2nd"), nps("退職テストB", "堀江院2nd"), nps("同名テスト", "堀江院"), nps("同名テスト", "福島院"), nps("在籍テストB", "堀江院2nd")],
      []
    );
    expect(rows).toEqual([
      { name: "同名テスト", store: "福島院" },
      { name: "在籍テストB", store: "堀江院2nd" },
    ]);
  });

  it("集計対象外（佐々木 淳）は従来どおり出さない", () => {
    expect(buildNoReportRows([nps("佐々木 淳", "楽々園院"), nps("佐々木　淳", "土橋院")], [])).toEqual([]);
  });

  it("担当者なし・「選択しない」は拾わない", () => {
    expect(buildNoReportRows([nps("", "福島院"), nps("選択しない", "福島院"), nps("  ", "福島院")], [])).toEqual([]);
  });

  it("店舗が違えば別人として扱う（名前だけで報告書の人に寄せない＝照合を緩めない）", () => {
    // 山田沙也香は姪浜院の報告書の人。春日院の回答は姪浜院の行に混ぜず、春日院の行として出す
    const rows = buildNoReportRows([nps("山田沙也香", "春日院")], [rep("山田沙也香", "姪浜院")]);
    expect(rows).toEqual([{ name: "山田沙也香", store: "春日院" }]);
  });

  it("大小文字・空白の違いは同じキー（既存の npsStaffKey と同じ正規化）", () => {
    expect(buildNoReportRows([nps("yoshie", "福島院"), nps("Yoshie ", "福島院")], [rep("Yoshie", "福島院")])).toEqual([]);
  });

  it("どの回答も「報告書の行」か「報告書なしの行」のちょうど片方に入る", () => {
    const records = [nps("A", "x院"), nps("B", "x院"), nps("A", "y院"), nps("選択しない", "x院")];
    const reported = [rep("A", "x院")];
    const noReport = new Set(buildNoReportRows(records, reported).map((r) => npsStaffKey(r.name, r.store)));
    const reportedKeys = new Set(reported.map((r) => npsStaffKey(r.name, r.storeNormalized)));
    for (const k of Array.from(npsKeysOf(records))) {
      expect(Number(noReport.has(k)) + Number(reportedKeys.has(k))).toBe(1);
    }
  });
});

describe("報告書が後から入ったとき（2026-11-30 林さん「報告書なしのときはそのまま出して報告書提出時に同期」）", () => {
  it("報告書なしの行は、その人の報告書の行が入ると消える（＝普通の行に置き換わる）", () => {
    const records = [nps("在籍テストA", "堀江院2nd"), nps("在籍テストB", "堀江院2nd")];
    const before = buildNoReportRows(records, [rep("在籍テストB", "堀江院2nd")]);
    expect(before).toEqual([{ name: "在籍テストA", store: "堀江院2nd" }]);
    const after = buildNoReportRows(records, [rep("在籍テストB", "堀江院2nd"), rep("在籍テストA", "堀江院2nd")]);
    expect(after).toEqual([]);
  });
});

describe("isCurrentYearMonth", () => {
  it("当月だけ true", () => {
    const now = new Date(2026, 10, 30, 15, 0);
    expect(isCurrentYearMonth("2026-11", now)).toBe(true);
    expect(isCurrentYearMonth("2026-10", now)).toBe(false);
  });
});
