import { describe, it, expect } from "vitest";
import { surveyStaffInStore } from "../client/src/lib/stylistAlias";
import { withStaffInStore, type NpsRecord } from "../client/src/hooks/useNpsData";

describe("surveyStaffInStore（アンケートの担当者名を店舗の中で名簿の人にそろえる）", () => {
  it("大文字小文字の違いは同じ人になる（岡本院 satsuki / Satsuki）", () => {
    expect(surveyStaffInStore("岡本院", "satsuki")).toBe(surveyStaffInStore("岡本院", "Satsuki"));
  });
  it("新しいフォームのローマ字の名字は、その店舗の人に寄る（春日院）", () => {
    expect(surveyStaffInStore("春日院", "Oka")).toBe(surveyStaffInStore("春日院", "岡沙紀"));
    expect(surveyStaffInStore("春日院", "Kai")).toBe(surveyStaffInStore("春日院", "甲斐久仁子"));
    expect(surveyStaffInStore("春日院", "Mizuki")).toBe(surveyStaffInStore("春日院", "水城ヒロ子"));
    expect(surveyStaffInStore("春日院", "Yamada")).toBe(surveyStaffInStore("春日院", "山田沙也香"));
  });
  it("漢字の名字だけでも、その店舗で1人に決まれば寄る（下伊福院 岡野 / 岡野 彩純）", () => {
    expect(surveyStaffInStore("下伊福院", "岡野")).toBe(surveyStaffInStore("下伊福院", "岡野 彩純"));
  });
  it("名簿に無い名前・別の店舗の名前はそのまま", () => {
    expect(surveyStaffInStore("下伊福院", "見本 花子")).toBe("見本 花子");
    expect(surveyStaffInStore("姪浜院", "Oka")).toBe("Oka");
    expect(surveyStaffInStore("春日院", "")).toBe("");
  });
  it("withStaffInStore は担当者名だけを変え、空の担当者はそのまま", () => {
    const base = { no: "", date: "2026/12/01", storeName: "春日院", storeShort: "春日院", menu: "", npsScore: 10,
      priceComment: "", spaceComment: "", staffComment: "", finishComment: "", review: "" };
    const out = withStaffInStore([{ ...base, staff: "Oka" }, { ...base, staff: "" }] as NpsRecord[]);
    expect(out[0].staff).toBe(surveyStaffInStore("春日院", "岡沙紀"));
    expect(out[0].npsScore).toBe(10);
    expect(out[1].staff).toBe("");
  });
});

describe("名簿に加えた人", () => {
  it("草加 ゆかり は下伊福院の名簿の人にそろう", () => {
    expect(surveyStaffInStore("下伊福院", "草加 ゆかり")).toBe("草加ゆかり");
  });
});

describe("異動した人の前の店舗の旧表示名", () => {
  it("山田さやかの姪浜院のころの「山田 沙也香」は、姪浜院の中だけ今の表示名にそろう", () => {
    expect(surveyStaffInStore("姪浜院", "山田 沙也香")).toBe(surveyStaffInStore("春日院", "Yamada"));
    expect(surveyStaffInStore("下伊福院", "山田 沙也香")).toBe("山田 沙也香");
  });
});
