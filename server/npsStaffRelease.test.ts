import { describe, expect, it } from "vitest";
import { mergeStaffRelease, readStaffRelease, responseRecords, type NpsRecord } from "../client/src/hooks/useNpsData";

const legacy = (date: string, staff: string, npsScore: number): NpsRecord => ({
  no: "1", date, storeName: "monet 春日院", storeShort: "春日院", menu: "", staff, npsScore,
  priceComment: "", spaceComment: "", staffComment: "", finishComment: "", review: "よかった",
});
const scores = (at: Record<number, number>) => Array.from({ length: 11 }, (_, i) => at[i] ?? 0);
const release = (rows: unknown[]) => ({ version: 1, fromMonth: "2026-12", rows });

describe("staff-level NPS release", () => {
  it("reads a valid release and rejects extra fields or bad scores", () => {
    expect(readStaffRelease(release([{ month: "2026-12", store: "春日院", staff: "Yamada", scores: scores({ 10: 2 }) }]))?.rows).toHaveLength(1);
    expect(readStaffRelease(release([{ month: "2026-12", store: "春日院", staff: "Yamada", scores: scores({ 10: 2 }), review: "x" }]))).toBeNull();
    expect(readStaffRelease(release([{ month: "2026-12", store: "春日院", staff: "Yamada", scores: [1, 2] }]))).toBeNull();
    expect(readStaffRelease(release([{ month: "2026-11", store: "春日院", staff: "Yamada", scores: scores({ 9: 1 }) }]))).toBeNull();
    expect(readStaffRelease(release([{ month: "2026-12", store: "春日院", staff: "<b>", scores: scores({ 9: 1 }) }]))).toBeNull();
  });

  it("adds the release to the legacy rows and makes legacy rows score-only from the switch month", () => {
    const approved = readStaffRelease(release([
      { month: "2026-12", store: "春日院", staff: "Yamada", scores: scores({ 10: 2, 6: 1 }) },
      { month: "2026-12", store: "春日院", staff: "", scores: scores({ 8: 1 }) },
    ]));
    const provisional = readStaffRelease(release([{ month: "2026-12", store: "春日院", staff: "Kai", scores: scores({ 10: 1 }) }]));
    const out = mergeStaffRelease([legacy("2026/11/30 10:00:00", "Yamada", 9), legacy("2026/12/03 10:00:00", "Yamada", 10)], approved, provisional);
    expect(out.filter((r) => r.date.startsWith("2026/11"))).toHaveLength(1);
    const dec = out.filter((r) => r.date.startsWith("2026/12"));
    expect(dec).toHaveLength(6);
    expect(dec.every((r) => r.aggregated && r.review === "" && r.no === "" && r.date === "2026/12/01")).toBe(true);
    expect(dec.filter((r) => r.staff === "Yamada").map((r) => r.npsScore).sort()).toEqual([10, 10, 10, 6]);
    expect(responseRecords(out)).toHaveLength(1);
  });

  it("keeps the legacy rows when no release is published", () => {
    const rows = [legacy("2026/12/03 10:00:00", "Yamada", 10)];
    expect(mergeStaffRelease(rows, null, null)).toBe(rows);
  });
});

import { mergeReleaseAnswers, mergeReleaseStoreAnswers, npsReleaseConsistent, npsStoreAnswersFromCsv, type NpsReleaseFiles } from "../scripts/verify/nps";

describe("morning check against the published staff aggregates", () => {
  const staff = readStaffRelease(release([
    { month: "2026-12", store: "春日院", staff: "Yamada", scores: scores({ 10: 2, 6: 1 }) },
    { month: "2026-12", store: "春日院", staff: "", scores: scores({ 8: 1 }) },
  ]));
  const stores = { version: 1 as const, fromMonth: "2026-12", rows: [{ month: "2026-12", store: "春日院", responses: 4, balance: 1 }] };
  const files = (patch: Partial<NpsReleaseFiles> = {}): NpsReleaseFiles => ({
    approvedStaff: staff, provisionalStaff: null, approvedStores: stores, provisionalStores: null, unreadable: false, ...patch,
  });

  it("matches when staff rows add up to the store rows", () => {
    expect(npsReleaseConsistent(files())).toBe(true);
  });
  it("fails when the sums differ, a store is missing or a file is unreadable", () => {
    expect(npsReleaseConsistent(files({ approvedStores: { ...stores, rows: [{ ...stores.rows[0], responses: 5 }] } }))).toBe(false);
    expect(npsReleaseConsistent(files({ approvedStores: { ...stores, rows: [...stores.rows, { month: "2026-12", store: "土橋院", responses: 1, balance: 1 }] } }))).toBe(false);
    expect(npsReleaseConsistent(files({ unreadable: true }))).toBe(false);
  });
  it("adds the aggregates to the legacy answers and skips unnamed ones", () => {
    const out = mergeReleaseAnswers([{ month: "2026-12", store: "春日院", staff: "Kai", score: 10 }, { month: "2026-11", store: "春日院", staff: "Kai", score: 9 }], staff, null);
    expect(out.filter((a) => a.month === "2026-12")).toHaveLength(4);
    expect(out.filter((a) => a.month === "2026-11")).toHaveLength(1);
    expect(out.every((a) => a.staff)).toBe(true);
  });
  it("counts unnamed and number-only answers for the store totals", () => {
    const csv = ['"No.","口コミ作成日","サロン名","メニュー","スタッフ選択","NPS点数"', '"1","2026/12/01","monet 春日院","x","4973","10"', '"2","2026/12/02","monet 春日院","x","選択しない","3"', '"3","2026/11/30","monet 春日院","x","Kai","9"'].join("\n");
    const out = mergeReleaseStoreAnswers(npsStoreAnswersFromCsv(csv), staff, null);
    expect(out.filter((a) => a.month === "2026-12").map((a) => a.score).sort((a, b) => a - b)).toEqual([3, 6, 8, 10, 10, 10]);
    expect(out.filter((a) => a.month === "2026-11")).toEqual([{ month: "2026-11", store: "春日院", score: 9 }]);
  });
});
