import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SalesAsOfNote } from "@/components/SalesAsOfNote";
import { parseSalesSummaryCsv } from "@/hooks/useSalesAsOf";
import {
  asOfLine,
  asOfSummary,
  buildSalesDetail,
  salesAsOf,
  type DetailDay,
  type DetailMonth,
  type OfficialMonth,
} from "@/lib/salesAsOf";

/**
 * 店舗別売上が「何日分まで」の数字か（2026-12-25）。金額・客数は作り物。
 * 一番大事なのは、確かめられないときに、もっともらしい日付を出さないこと。
 */
const at = (jst: string) => new Date(`${jst}:00+09:00`);
const NOON = at("2026-12-25T12:00");
const off = (storeName: string, yearMonth: string, totalSales: number): OfficialMonth => ({ storeName, yearMonth, totalSales });
const mon = (storeName: string, yearMonth: string, netSales: number | null, customers: number | null = 50): DetailMonth => ({
  storeName, yearMonth, netSales, customers,
});
const day = (store: string, date: string, customers = 5): DetailDay => ({ store, date, customers });
const judge = (official: OfficialMonth[], months: DetailMonth[], days: DetailDay[], o: { store?: string; months?: string[]; now?: Date } = {}) => {
  const now = o.now ?? NOON;
  const today = new Date(now.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
  return salesAsOf({ store: o.store ?? "A院", months: o.months, official, detail: buildSalesDetail(months, days, today), now });
};
const text = (a: ReturnType<typeof salesAsOf>) => a && asOfLine(a).parts.join("");

describe("売上が何日分までか", () => {
  const days = [day("A院", "2026-12-23"), day("A院", "2026-12-24")];

  it("明細の合計と1円まで同じなら、明細の最新日まで", () => {
    const a = judge([off("A院", "2026-12", 1000)], [mon("A院", "2026-12", 1000)], days);
    expect(text(a)).toBe("売上・客数は12/24分まで");
    expect(asOfLine(a!).warn).toBe(false);
  });

  it("2026-12-25の朝：売上だけ前の日のままなら、日ごとの表の最新日を売上の日付にしない", () => {
    const a = judge([off("A院", "2026-12", 900)], [mon("A院", "2026-12", 1000)], days);
    expect(a).toEqual({ status: "behind", date: "2026-12-24" });
    expect(text(a)).toBe("売上・客数に12/24分が入っていない可能性");
    expect(asOfLine(a!).warn).toBe(true);
  });

  it("院ごとに違う日も分けて出す", () => {
    const official = [off("A院", "2026-12", 1000), off("B院", "2026-12", 400)];
    const months = [mon("A院", "2026-12", 1000), mon("B院", "2026-12", 500)];
    expect(judge(official, months, days, { store: "A院" })?.status).toBe("confirmed");
    expect(judge(official, months, days, { store: "B院" })?.status).toBe("behind");
  });

  it("その日に会計が無かった院も、合計が同じなら全店の最新日まで", () => {
    const a = judge([off("B院", "2026-12", 500)], [mon("A院", "2026-12", 1000), mon("B院", "2026-12", 500)], [...days, day("B院", "2026-12-20")], { store: "B院" });
    expect(text(a)).toBe("売上・客数は12/24分まで");
  });

  it("終わった月は、翌月の行があれば月末まで。2つの集計が恒常的にずれていても注意にしない", () => {
    const official = [off("A院", "2026-11", 700), off("A院", "2026-12", 1000)];
    const months = [mon("A院", "2026-11", 999), mon("A院", "2026-12", 1000)];
    expect(text(judge(official, months, days, { months: ["2026-11"] }))).toBe("売上・客数は11/30分まで");
    // 明細が読めなくても、翌月の行だけで分かる
    expect(text(judge(official, [], [], { months: ["2026-11"] }))).toBe("売上・客数は11/30分まで");
  });

  it("月が替わった朝に売上だけ更新できなかったとき、前の月を月末までと言い切らない", () => {
    const now = at("2027-01-02T12:00");
    const jan = [day("A院", "2026-12-31"), day("A院", "2027-01-01")];
    const months = [mon("A院", "2026-12", 1000), mon("A院", "2027-01", 100)];
    expect(judge([off("A院", "2026-12", 900)], months, jan, { now })).toEqual({ status: "behind", date: "2026-12-31" });
    expect(text(judge([off("A院", "2026-12", 1000)], months, jan, { now }))).toBe("売上・客数は12/31分まで");
  });

  it("月の初めで会計がまだ無い", () => {
    const now = at("2027-01-01T12:00");
    const official = [off("A院", "2026-12", 1000), off("A院", "2027-01", 0)];
    const a = judge(official, [mon("A院", "2026-12", 1000)], [day("A院", "2026-12-31")], { months: ["2027-01"], now });
    expect(text(a)).toBe("1月の売上はまだありません");
  });

  it("複数の月・全期間は、中に入る最後の月の日付", () => {
    const official = [off("A院", "2026-10", 1), off("A院", "2026-11", 1), off("A院", "2026-12", 1000)];
    const months = [mon("A院", "2026-12", 1000)];
    expect(text(judge(official, months, days, { months: ["2026-10", "2026-11"] }))).toBe("売上・客数は11/30分まで");
    expect(text(judge(official, months, days))).toBe("売上・客数は12/24分まで");
  });

  it("取得が丸ごと止まったら日付が古いままになり、注意の色になる。朝の取得前は普通の表示", () => {
    const old = [day("A院", "2026-12-23")];
    const official = [off("A院", "2026-12", 900)];
    const months = [mon("A院", "2026-12", 900)];
    const noon = judge(official, months, old);
    expect(text(noon)).toBe("売上・客数は12/23分まで");
    expect(asOfLine(noon!).warn).toBe(true);
    const early = judge(official, months, old, { now: at("2026-12-25T07:00") });
    expect(asOfLine(early!).warn).toBe(false);
  });

  it("その日のうちに取り直した数字は「途中まで」", () => {
    const a = judge([off("A院", "2026-12", 1000)], [mon("A院", "2026-12", 1000)], [day("A院", "2026-12-25")]);
    expect(text(a)).toBe("売上・客数は12/25の途中まで");
  });
});

describe("確かめられないときは日付を出さない", () => {
  const days = [day("A院", "2026-12-24")];
  const official = [off("A院", "2026-12", 1000)];
  const UNKNOWN = { status: "unknown" };

  it("明細が読めない・日ごとの表が空・未来の日付がある", () => {
    expect(judge(official, [], days)).toEqual(UNKNOWN);
    expect(judge(official, [mon("A院", "2026-12", 1000)], [])).toEqual(UNKNOWN);
    expect(judge(official, [mon("A院", "2026-12", 1000)], [day("A院", "2026-12-26")])).toEqual(UNKNOWN);
  });

  it("明細から10〜12月が消えたとき（12/16の朝）", () => {
    expect(judge(official, [mon("A院", "2026-09", 800)], [day("A院", "2026-09-30")])).toEqual(UNKNOWN);
  });

  it("画面の数字のほうが明細より大きい", () => {
    expect(judge(official, [mon("A院", "2026-12", 900)], days)).toEqual(UNKNOWN);
  });

  it("日ごとの表だけ新しい（書き込みの途中で止まった）", () => {
    // 月の客数5人に、日ごとの合計が10人。月合計のほうは古い
    const more = [day("A院", "2026-12-23"), day("A院", "2026-12-24")];
    expect(judge(official, [mon("A院", "2026-12", 1000, 5)], more)).toEqual(UNKNOWN);
  });

  it("明細の金額が読めない・同じ院が2行ある", () => {
    expect(judge(official, [mon("A院", "2026-12", null)], days)).toEqual(UNKNOWN);
    expect(judge(official, [mon("A院", "2026-12", 1000), mon("A院", "2026-12", 1000)], days)).toEqual(UNKNOWN);
  });

  it("サロンボードの数字が無い院は何も出さない", () => {
    expect(judge(official, [mon("A院", "2026-12", 1000)], days, { store: "C院" })).toBeNull();
  });
});

describe("全店のまとめと見た目", () => {
  const ok = { status: "confirmed", date: "2026-12-24", partial: false, missingFrom: null, missingTo: null } as const;
  const behind = { status: "behind", date: "2026-12-24" } as const;
  const lines = (items: Parameters<typeof asOfSummary>[0]) => asOfSummary(items).map((l) => l.parts.join(""));

  it("全院同じなら1行、違う院があれば名前を出す", () => {
    expect(lines([{ store: "A院", asOf: ok }, { store: "B院", asOf: ok }, { store: "C院", asOf: null }])).toEqual(["全2院の売上・客数は12/24分まで"]);
    expect(lines([{ store: "A院", asOf: behind }, { store: "B院", asOf: ok }, { store: "C院", asOf: ok }, { store: "D院", asOf: ok }, { store: "E院", asOf: ok }])).toEqual([
      "4院の売上・客数は12/24分まで",
      "A院の売上・客数に12/24分が入っていない可能性",
    ]);
  });

  it("古いままの日は、入っていない日を書く", () => {
    const late = { ...ok, date: "2026-12-22", missingFrom: "2026-12-23", missingTo: "2026-12-24" };
    expect(lines([{ store: "A院", asOf: late }])).toEqual(["全1院の売上・客数は12/22分まで。12/23〜12/24分はまだ入っていません"]);
  });

  it("数字が何も無い期間は出さない", () => {
    expect(asOfSummary([{ store: "A院", asOf: null }])).toEqual([]);
  });

  it("かたまりごとに折り返す", () => {
    const html = renderToStaticMarkup(createElement(SalesAsOfNote, { line: asOfLine(behind) }));
    expect(html).toContain('data-warn="1"');
    expect(html.match(/class="inline-block"/g)).toHaveLength(3);
  });
});

describe("売上明細の月合計（sales_summary）の読み取り", () => {
  it("見出しで列を引き、正式名を店名に畳む", () => {
    const csv = [
      '"店舗","年月","純売上","技術","店販","その他","客数"',
      '"monet 白髪染めと髪質改善のサロン 堀江院 2nd【モネ】","2026-12","1,000","900","100","0","12"',
      '"monet 白髪染めと髪質改善のサロン 本通り院【モネ】","2026-12","","0","0","0","3"',
    ].join("\n");
    expect(parseSalesSummaryCsv(csv)).toEqual([
      { storeName: "堀江院2nd", yearMonth: "2026-12", netSales: 1000, customers: 12 },
      { storeName: "本通り院", yearMonth: "2026-12", netSales: null, customers: 3 },
    ]);
  });

  it("見出しが違えば読まない", () => {
    expect(parseSalesSummaryCsv('"店舗","年月"\n"A院","2026-12"')).toEqual([]);
  });
});
