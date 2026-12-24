import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import { STORE_MASTER } from "../client/src/data/storeMaster";
import { judgeMissing, missingStores, storeAliases } from "../scripts/ops/salonboard_no_sales.mjs";

/**
 * 「Salon Board store-day coverage」が 2026-12-21〜24 に4日続けて失敗した件。金額・客数は作り物。
 *  - 本通り院: 行はあるのに、正式名のまま届くので「行なし」と数えていた（読み替えが春日院だけの手書きだった）
 *  - 堀江院2nd: 会計0件の日は行ができない。取り漏れとは、月の純売上が公式と一致するかで見分ける
 */
const DAY = "2026-12-22";
const ROSTER = ["堀江院", "堀江院2nd", "春日院", "本通り院"];
const LONG = (s: string) => `monet 白髪染めと髪質改善のサロン ${s}【モネ】`;

const daily = (...stores: string[]) =>
  ['"店舗","日付"', '"堀江院2nd","2026-12-20"', ...stores.map((s) => `"${s}","${DAY}"`)].join("\n");
const summary = (sales: Record<string, number>) =>
  ['"店舗","年月","純売上"', ...Object.entries(sales).map(([s, n]) => `"${LONG(s)}","2026-12","${n}"`)].join("\n");
const official = (sales: Record<string, number>) =>
  ['"店舗","年月","純売上"', ...Object.entries(sales).map(([s, n]) => `"${s}","2026-12","${n}"`)].join("\n");

const DETAIL = { 堀江院: 200000, "堀江院 2nd": 50000, 春日院: 120000, 本通り院: 30000 };
const OFFICIAL = { 堀江院: 200000, "堀江院 2nd": 50000, "春日院【モネ】": 120000, "本通り院【モネ】【12/21NEW OPEN（予定）】": 30000 };
const judge = (missing: string[], summaryCsv: string | null, officialCsv: string | null) =>
  judgeMissing({ missing, rosterSize: ROSTER.length, day: DAY, summaryCsv, officialCsv, stores: STORE_MASTER });

describe("客数の行がない院の見分け", () => {
  it("正式名で届く院を、店舗マスタから読み替える（新店を手で書き足さない）", () => {
    const csv = daily("堀江院", LONG("春日院"), LONG("本通り院"));
    const aliases = storeAliases(csv, STORE_MASTER);
    expect(aliases).toEqual({ [LONG("春日院")]: "春日院", [LONG("本通り院")]: "本通り院" });
    expect(missingStores(csv, aliases, ROSTER, DAY)).toEqual(["堀江院2nd"]);
  });
  it("月の純売上が1円まで同じなら会計0件の日", () => {
    expect(judge(["堀江院2nd"], summary(DETAIL), official(OFFICIAL))).toEqual([{ store: "堀江院2nd", verdict: "no_sales" }]);
  });
  it("明細の合計が公式より小さければ取り漏れの疑い（会計0件にしない）", () => {
    expect(judge(["堀江院2nd"], summary({ ...DETAIL, "堀江院 2nd": 37000 }), official(OFFICIAL))).toEqual([
      { store: "堀江院2nd", verdict: "sales_differ" },
    ]);
  });
  it("月に会計が1件もない院は、公式も0円のときだけ会計0件", () => {
    const { "堀江院 2nd": _, ...rest } = DETAIL;
    expect(judge(["堀江院2nd"], summary(rest), official({ ...OFFICIAL, "堀江院 2nd": 0 }))[0].verdict).toBe("no_sales");
    expect(judge(["堀江院2nd"], summary(rest), official(OFFICIAL))[0].verdict).toBe("sales_differ");
  });
  it("比べる材料がそろわなければ未確認のまま（通さない）", () => {
    const { "堀江院 2nd": _, ...rest } = OFFICIAL;
    for (const [s, o] of [
      [null, official(OFFICIAL)],
      [summary(DETAIL), null],
      [summary({}), official(OFFICIAL)],
      ['"店舗","純売上"\n"堀江院2nd","50000"', official(OFFICIAL)],
      [summary(DETAIL), official(rest)],
      [summary(DETAIL), `${official(OFFICIAL)}\n"堀江院2nd","2026-12","50000"`],
      [summary(DETAIL), official(OFFICIAL).replace('"50000"', '"取得失敗"')],
    ]) {
      expect(judge(["堀江院2nd"], s, o)[0].verdict).toBe("unverified");
    }
  });
  it("どの院にも前日の行がなければ、金額が合っていても会計0件にしない", () => {
    expect(judge(ROSTER, summary(DETAIL), official(OFFICIAL)).every((j) => j.verdict === "unverified")).toBe(true);
  });
});

describe("点検の結果（salonboard_outage.py まで通す）", () => {
  const run = (csv: string, summaryCsv: string | null, officialCsv: string | null) => {
    const aliases = storeAliases(csv, STORE_MASTER);
    const judged = judge(missingStores(csv, aliases, ROSTER, DAY), summaryCsv, officialCsv);
    const dir = mkdtempSync(join(tmpdir(), "coverage-test-"));
    try {
      writeFileSync(join(dir, "in.csv"), csv);
      writeFileSync(join(dir, "profile.json"), JSON.stringify({
        expected_stores: ROSTER, aliases,
        no_sales_by_date: { [DAY]: judged.filter((j) => j.verdict === "no_sales").map((j) => j.store) },
      }));
      const r = spawnSync("python3", ["scripts/ops/salonboard_outage.py", "--fixture", join(dir, "in.csv"),
        "--profile", join(dir, "profile.json"), "--clock", "2026-12-23T09:00:00+09:00"], { encoding: "utf8" });
      return { code: r.status, ...JSON.parse(r.stdout) };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };
  const three = daily("堀江院", LONG("春日院"), LONG("本通り院"));

  it("12/22の形（本通り院は正式名・堀江院2ndは会計0件）は成功になる", () => {
    expect(run(three, summary(DETAIL), official(OFFICIAL))).toMatchObject({
      code: 0, status: "coverage_complete", covered_store_count: 3, no_sales_verified_store_count: 1, missing_store_count: 0,
    });
  });
  it("取り漏れ・未確認は今までどおり失敗する", () => {
    expect(run(three, summary({ ...DETAIL, "堀江院 2nd": 37000 }), official(OFFICIAL))).toMatchObject({ code: 1, status: "partial_coverage" });
    expect(run(three, null, null)).toMatchObject({ code: 1, status: "partial_coverage" });
  });
  it("全院の行がない日は今までどおり失敗する", () => {
    expect(run(daily(), summary(DETAIL), official(OFFICIAL))).toMatchObject({ code: 1, status: "missing_target_date" });
  });
});
