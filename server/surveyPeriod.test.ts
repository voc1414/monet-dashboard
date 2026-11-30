import { describe, it, expect } from "vitest";
import { staffWithDataInPeriod, staffDetailHref, fallbackDetailMonth, surveyStaffKey } from "../client/src/lib/surveyPeriod";

// アンケート一覧・詳細の期間の扱い（2026-11-30 林さん指示「アンケート一覧と詳細の直しは出してOK」）
const s = (name: string, store: string) => ({ name, store });
const nps = (entries: Array<[string, string, number]>) =>
  new Map(entries.map(([n, st, total]) => [surveyStaffKey(n, st), { total }]));
const fk = (entries: Array<[string, string, number]>) => new Map(entries.map(([n, st, c]) => [surveyStaffKey(n, st), c]));

describe("staffWithDataInPeriod", () => {
  const staff = [s("Mimi", "堀江院2nd"), s("ミミ", "堀江院2nd"), s("Mika", "堀江院"), s("山田沙也香", "春日院")];
  it("1か月・年間・期間：NPSかファンくるがある人だけ（0件の人は並べない）", () => {
    const out = staffWithDataInPeriod(staff, ["2026-11"], nps([["Mimi", "堀江院2nd", 3], ["山田沙也香", "春日院", 5]]), fk([]));
    expect(out.map((x) => x.name)).toEqual(["Mimi", "山田沙也香"]);
    const yearly = staffWithDataInPeriod(staff, ["2026-01", "2026-02"], nps([]), fk([["ミミ", "堀江院2nd", 1]]));
    expect(yearly.map((x) => x.name)).toEqual(["ミミ"]);
  });
  it("全期間は全員（従来どおり）", () => {
    expect(staffWithDataInPeriod(staff, "all", nps([]), fk([]))).toHaveLength(4);
  });
  it("件数は期間で絞った値を渡す前提。期間内の件数が全員0なら誰も並ばない", () => {
    expect(staffWithDataInPeriod(staff, ["2026-12"], nps([["Mimi", "堀江院2nd", 0]]), fk([["ミミ", "堀江院2nd", 0]]))).toHaveLength(0);
  });
  it("キーは空白を除くだけ（照合を緩めない：大文字小文字・店舗は区別する）", () => {
    const out = staffWithDataInPeriod([s("山田 沙也香", "姪浜院"), s("mimi", "堀江院2nd")], ["2026-10"],
      nps([["山田沙也香", "姪浜院", 4], ["Mimi", "堀江院2nd", 9]]), fk([]));
    expect(out.map((x) => x.name)).toEqual(["山田 沙也香"]);
  });
});

describe("staffDetailHref", () => {
  it("1か月なら ?month=YYYY-MM（スタッフ一覧の未提出欄と同じ形）", () => {
    expect(staffDetailHref("春日院", "山田沙也香", ["2026-11"])).toBe(
      `/staff/${encodeURIComponent("春日院")}/${encodeURIComponent("山田沙也香")}?month=2026-11`
    );
  });
  it("全期間・年間・期間は ?month を付けない（詳細は ?month しか受け取らない）", () => {
    expect(staffDetailHref("堀江院", "Akiko", "all")).not.toContain("?");
    expect(staffDetailHref("堀江院", "Akiko", ["2026-10", "2026-11"])).not.toContain("?");
  });
});

describe("fallbackDetailMonth", () => {
  it("?month なし・既定の月（先月）にデータ無し → データがある最新の月", () => {
    expect(fallbackDetailMonth(false, ["2026-10"], ["2026-11"])).toBe("2026-11");
    expect(fallbackDetailMonth(false, ["2026-10"], ["2026-07", "2026-09"])).toBe("2026-09");
  });
  it("?month ありなら何もしない（従来どおり）", () => {
    expect(fallbackDetailMonth(true, ["2026-10"], ["2026-11"])).toBeNull();
  });
  it("既定の月にデータがあれば何もしない／データが1か月も無ければ何もしない／全期間なら何もしない", () => {
    expect(fallbackDetailMonth(false, ["2026-10"], ["2026-11", "2026-10"])).toBeNull();
    expect(fallbackDetailMonth(false, ["2026-10"], [])).toBeNull();
    expect(fallbackDetailMonth(false, "all", ["2026-11"])).toBeNull();
  });
  it("スタッフ表示：返す月は必ずその人の月の選択肢（手で選べる月）の中だけ。選択肢に無い月（今まで見せていない月）は出さない", () => {
    const cases: Array<[string[], string[]]> = [
      [["2026-10"], ["2026-11"]],
      [["2026-10"], ["2026-03", "2026-05"]],
      [["2026-09"], ["2026-11", "2026-08", "2026-12"]],
    ];
    for (const [def, months] of cases) {
      const m = fallbackDetailMonth(false, def, months);
      expect(m === null || months.includes(m)).toBe(true);
    }
  });
});

import { isRetiredInRoster } from "../client/src/lib/newBadge";
describe("isRetiredInRoster（アンケート一覧・スタッフ一覧の報告書なし行で使う退職判定）", () => {
  it("名簿で退職なら、退職月が空欄でも退職（月を見ない）", () => {
    expect(isRetiredInRoster("Minaho", "堀江院2nd")).toBe(true); // 退職月 空欄
    expect(isRetiredInRoster("Mika", "堀江院")).toBe(true); // 退職月 空欄
    expect(isRetiredInRoster("Hiromi", "堀江院2nd")).toBe(true); // 退職月 2026-07
    expect(isRetiredInRoster("西本 美華", "堀江院")).toBe(true); // 本名でも
  });
  it("呼び名は店舗とセット：同じ呼び名の在籍者は退職にしない（照合を緩めない）", () => {
    expect(isRetiredInRoster("Mika", "福島院")).toBe(false);
    expect(isRetiredInRoster("Hiromi", "高槻院")).toBe(false);
    expect(isRetiredInRoster("Mimi", "堀江院2nd")).toBe(false);
  });
});
