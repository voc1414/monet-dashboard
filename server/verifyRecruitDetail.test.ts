import { describe, expect, it } from "vitest";
import { evaluateRecruitDetail, expectedDetailLines, type RecruitDetailScreen } from "../scripts/verify/recruitDetail";
import type { RecruitRow, RecruitSource } from "../scripts/verify/recruit";
import { VERIFY_GROUPS, VERIFY_ROW_IDS } from "../scripts/verify/items";

// 架空の店・行だけ（名前の列は使わない）
const row = (store: string, stage: string, employment = ""): RecruitRow => ({ store, hope: "", employment, stage, oldStatus: "", dashboardTarget: stage === "入社済" });
const src: RecruitSource = {
  stageOptions: [],
  rows: [
    row("A院", "入社済", "正社員"),
    row("A院", "入社済", "時短正社員A"),
    row("A院", "入社済", "パート"),
    row("A院", "仮入社", "パート"),
    row("A院", "面接予定"),
    row("A院", "面接予定"),
    row("A院", "見学待ち"),
    row("A院", "退職", "パート"),
    row("A院", "入社前"),
    row("A院", ""),
    row("B院", "入社済", "日短正社員B"),
  ],
};
const good = (): RecruitDetailScreen => ({ buttons: ["A院", "B院"], stores: JSON.parse(JSON.stringify(expectedDetailLines(src))) });

describe("採用の店の窓の照合（R15〜R17）", () => {
  it("項目IDが照合の一覧に入っている", () => {
    for (const id of ["R15", "R16", "R17"]) {
      expect(VERIFY_ROW_IDS).toContain(id);
      expect(VERIFY_GROUPS as readonly string[]).toContain(id);
    }
  });

  it("Notion から数えた行（0人は出さない）", () => {
    expect(expectedDetailLines(src)["A院"].sort()).toEqual(
      [
        "在籍の内訳|正社員|1名",
        "在籍の内訳|時短|1名",
        "在籍の内訳|パート|1名",
        "在籍の内訳|社員の計（正社員＋時短＋日短）|2名",
        "採用予定|仮入社|1名",
        "採用予定|うちパート|1名",
        "選考中（フェーズ別）|見学待ち|1名",
        "選考中（フェーズ別）|面接予定|2名",
        "選考中（フェーズ別）|選考中の計|3名",
        "終了|退職|1名",
        "数えていない人|入社前|1名",
        "数えていない人|採用・在籍が空|1名",
      ].sort(),
    );
  });

  it("画面が数えどおりなら3項目とも一致", () => {
    const r = evaluateRecruitDetail(src, good());
    expect(r.problems).toEqual([]);
    expect(r.items.map((i) => i.status)).toEqual(["match", "match", "match"]);
  });

  it("(a) 人数違い・(b) 行が無い・(c) 0人の行や余計な行・(d) 二重 はそれぞれ不一致", () => {
    const a = good(); a.stores["A院"] = a.stores["A院"]!.map((l) => (l === "選考中（フェーズ別）|面接予定|2名" ? "選考中（フェーズ別）|面接予定|1名" : l));
    expect(evaluateRecruitDetail(src, a).items.find((i) => i.id === "R15")?.status).toBe("mismatch");
    const b = good(); b.stores["B院"] = [];
    const rb = evaluateRecruitDetail(src, b);
    expect(rb.items.find((i) => i.id === "R16")?.status).toBe("mismatch");
    expect(rb.problems.every((p) => p.check === "b")).toBe(true);
    const c = good(); c.stores["B院"]!.push("終了|辞退|0名");
    expect(evaluateRecruitDetail(src, c).items.find((i) => i.id === "R17")?.status).toBe("mismatch");
    const d = good(); d.stores["A院"]!.push("在籍の内訳|正社員|1名");
    expect(evaluateRecruitDetail(src, d).problems.some((p) => p.check === "d" && p.id === "R16")).toBe(true);
    const e = good(); e.buttons.push("A院");
    expect(evaluateRecruitDetail(src, e).items.every((i) => i.status === "mismatch")).toBe(true);
  });

  it("(b) Notion に行がある店が画面に無いと不一致。窓が無い店として出ていれば比べない", () => {
    const s = good(); s.buttons = ["A院"]; delete s.stores["B院"];
    expect(evaluateRecruitDetail(src, s).items.find((i) => i.id === "R16")?.status).toBe("mismatch");
    s.noDialog = ["B院"];
    expect(evaluateRecruitDetail(src, s).problems).toEqual([]);
  });

  it("(e) 退職の人を在籍に数えた画面は不一致", () => {
    const s = good();
    s.stores["A院"] = s.stores["A院"]!.map((l) => (l === "在籍の内訳|パート|1名" ? "在籍の内訳|パート|2名" : l));
    expect(evaluateRecruitDetail(src, s).items.find((i) => i.id === "R16")?.status).toBe("mismatch");
  });

  it("窓を読めなかった・画面が無いときは一致にしない", () => {
    const s = good(); s.stores["A院"] = null;
    expect(evaluateRecruitDetail(src, s).items.every((i) => i.status === "mismatch")).toBe(true);
    expect(evaluateRecruitDetail(src, null).items.every((i) => i.status === "nodata")).toBe(true);
    expect(evaluateRecruitDetail(null, good()).items.every((i) => i.status === "nodata")).toBe(true);
  });
});
