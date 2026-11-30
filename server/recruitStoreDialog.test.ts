/**
 * 採用の店の詳細窓（表示だけ）。見出しの順・0人のフェーズ・理想の式・終了と数えていない人の分け方。
 * 架空の名前だけを使う（実在のスタッフ名をテストに書かない）。
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RecruitStoreDetail, idealText } from "../client/src/components/RecruitStoreDialog";
import { slotsForStore } from "../client/src/lib/recruitHeadcount";
import { summarizeRecruit, type RecruitCell, type RecruitSnapshot } from "../client/src/lib/recruitSummary";

const cell = (c: Partial<RecruitCell>): RecruitCell => ({
  store: "", hope: "", employment: "", stage: "", oldStatus: "", dashboardTarget: false, count: 1, ...c,
});

const SNAP: RecruitSnapshot = {
  syncedAt: "2026-11-30T00:00:00.000Z",
  rowCount: 9,
  options: { stage: [], employment: [], store: [] },
  cells: [
    cell({ store: "テスト院", employment: "日短正社員A", stage: "入社済", dashboardTarget: true }),
    cell({ store: "テスト院", employment: "パート", stage: "入社済", dashboardTarget: true, count: 2 }),
    cell({ store: "テスト院", employment: "正社員", stage: "仮入社" }),
    cell({ store: "テスト院", stage: "事前ヒアリング待ち", count: 2 }),
    cell({ store: "テスト院", stage: "入社前", count: 3 }),
    cell({ store: "テスト院", stage: "退職", count: 5 }),
    cell({ store: "テスト院", stage: "お断り", count: 2 }),
    cell({ store: "テスト院", stage: "", count: 1 }),
  ],
};

function render(seats: number | null, idealStaff: number | null = null, idealPart: number | null = null, store = "テスト院") {
  const s = summarizeRecruit(SNAP, ["テスト院", "空の院"]);
  const row = s.stores.find((r) => r.store === store)!;
  const slots = slotsForStore(row, { name: store, seats, idealStaff, idealPart });
  const people = [
    { name: "山田 花子", store: "テスト院", hope: "", employment: "日短正社員A", stage: "入社済" },
    { name: "佐藤 一郎", store: "テスト院", hope: "", employment: "パート", stage: "入社済" },
  ];
  return renderToStaticMarkup(createElement(RecruitStoreDetail, { row, slots, people: store === "テスト院" ? people : [] }));
}

function sectionText(html: string, title: string): string {
  const start = html.indexOf(`【<!-- -->${title}<!-- -->】`) >= 0 ? html.indexOf(`【<!-- -->${title}<!-- -->】`) : html.indexOf(`【${title}】`);
  expect(start).toBeGreaterThanOrEqual(0);
  const next = html.indexOf("<section", start);
  return html.slice(start, next < 0 ? undefined : next).replace(/<!-- -->/g, "");
}

/** 1行（見出しの下の li）の人数。label の行が無ければ null */
function countOf(t: string, label: string): number | null {
  const m = t.match(new RegExp(`<span class="min-w-0[^"]*">${label}</span><span class="shrink-0 tabular-nums">(?:<span[^>]*>)?(\\d+)名`));
  return m ? Number(m[1]) : null;
}

describe("採用の店の詳細窓", () => {
  it("見出しが決めた順に並ぶ（黒背景・白文字）", () => {
    const html = render(6).replace(/<!-- -->/g, "");
    const titles = [...html.matchAll(/【([^】]+)】/g)].map((m) => m[1]);
    // 内定未契約は0人なので見出しごと出ない
    expect(titles).toEqual(["席数", "理想", "在籍の内訳", "在籍の人", "採用予定", "選考中（フェーズ別）", "あと", "数えていない人", "終了"]);
    expect(html).toContain("bg-black");
    expect(html).toContain("text-white");
    expect(html).not.toContain("<details");
  });

  it("理想は自動なら式、手入力なら Notion で設定、席数も無ければ未設定", () => {
    const html = render(6);
    const ideal = sectionText(html, "理想");
    expect(ideal).toContain("6名（席数6×1）");
    expect(ideal).toContain("3名（席数6×0.5、切り上げ）");
    expect(sectionText(render(6, 4), "理想")).toContain("4名（Notionで設定）");
    expect(sectionText(render(null), "理想")).toContain("未設定");
    expect(idealText(2, "auto", 3, 0.5)).toBe("2名（席数3×0.5、切り上げ）");
  });

  it("在籍の内訳は1行1項目（パートも出す）", () => {
    const t = sectionText(render(6), "在籍の内訳");
    expect(countOf(t, "正社員")).toBeNull();
    expect(countOf(t, "時短")).toBeNull();
    expect(countOf(t, "日短")).toBe(1);
    expect(countOf(t, "パート")).toBe(2);
  });

  it("選考中は1人以上のフェーズだけ、選考の進む順に出す", () => {
    const t = sectionText(render(6), "選考中（フェーズ別）");
    expect(countOf(t, "事前ヒアリング待ち")).toBe(2);
    for (const k of ["事前ヒアリング済み", "見学待ち", "面接予定", "空き待ち", "内定済み未契約"]) expect(t).not.toContain(k);
    expect(t).toContain("選考中の計");
  });

  it("人数0の行はどこにも出さない", () => {
    const html = render(6).replace(/<!-- -->/g, "");
    expect(html).not.toMatch(/>0名</);
    expect(html).not.toContain("内定済み契約完了");
    expect(html).not.toContain("自然辞退");
  });

  it("見出しの下が全部0なら見出しごと出さない（席数・理想は残す）", () => {
    const html = render(4, null, null, "空の院").replace(/<!-- -->/g, "");
    const titles = [...html.matchAll(/【([^】]+)】/g)].map((m) => m[1]);
    expect(titles).toEqual(["席数", "理想", "あと"]);
    expect(html).not.toContain("recruit-people");
  });

  it("あとが社員・パートとも0なら【あと】ごと出さない。片方だけ0ならその行だけ消す", () => {
    // 理想 社員2 − 在籍1 − 採用予定1 = 0、パート 2 − 2 = 0
    const both = render(6, 2, 2).replace(/<!-- -->/g, "");
    expect(both).not.toContain("【あと】");
    // 理想 社員2 → 0、パート 3 − 2 = 1
    const one = sectionText(render(6, 2), "あと");
    expect(countOf(one, "社員")).toBeNull();
    expect(countOf(one, "パート")).toBe(1);
  });

  it("理想が無い（席数も無い）ときのあとは未設定のまま出す", () => {
    const t = sectionText(render(null), "あと");
    expect(t).toContain("未設定");
  });

  it("入社前は数えていない人、お断り・退職は終了に分かれる（数はそのまま）", () => {
    const html = render(6);
    const notCounted = sectionText(html, "数えていない人");
    const ended = sectionText(html, "終了");
    expect(countOf(notCounted, "入社前")).toBe(3);
    expect(notCounted).toContain("採用・在籍が空");
    expect(notCounted).not.toContain("退職");
    expect(countOf(ended, "退職")).toBe(5);
    expect(countOf(ended, "お断り")).toBe(2);
    expect(ended).not.toContain("自然辞退");
    expect(ended).not.toContain("辞退<");
    expect(ended).not.toContain("入社前");
  });

  it("あとは社員・パート別、在籍の人は1人1行", () => {
    const html = render(6);
    const after = sectionText(html, "あと");
    expect(after).toContain("理想−在籍−採用予定。マイナスは0");
    // 理想 社員6 − 在籍1 − 採用予定1 = 4、パート 3 − 2 − 0 = 1
    expect(countOf(after, "社員")).toBe(4);
    expect(countOf(after, "パート")).toBe(1);
    expect(sectionText(html, "在籍の人")).toContain('data-testid="recruit-people"');
  });
});
