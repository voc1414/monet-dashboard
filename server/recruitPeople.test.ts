import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import nameStages from "../client/src/data/recruitNameStages.json";
import {
  NAME_STAGES,
  peopleByStore,
  peopleMismatch,
  type RecruitCell,
  type RecruitSnapshot,
} from "../client/src/lib/recruitSummary";

// 架空の名前だけを使う（実在のスタッフ名をテストに書かない）
const cell = (c: Partial<RecruitCell>): RecruitCell => ({
  store: "", hope: "", employment: "", stage: "", oldStatus: "", dashboardTarget: false, count: 1, ...c,
});

const SNAP: RecruitSnapshot = {
  syncedAt: "2026-11-29T00:00:00.000Z",
  rowCount: 4,
  options: { stage: [], employment: [], store: [] },
  cells: [
    cell({ store: "土橋院", employment: "パート", stage: "入社済" }),
    cell({ store: "本通り院", employment: "正社員", stage: "入社済" }),
    cell({ store: "土橋院", employment: "正社員", stage: "入社済" }),
    cell({ hope: "その他", stage: "事前ヒアリング待ち" }),
  ],
  people: [
    { name: "架空 花子", store: "土橋院", hope: "", employment: "パート", stage: "入社済" },
    { name: "架空 次郎", store: "本通り院", hope: "", employment: "正社員", stage: "入社済" },
    { name: "架空 太郎", store: "土橋院", hope: "", employment: "正社員", stage: "入社済" },
  ],
};

describe("採用画面の名前（在籍だけ）", () => {
  it("名前を出す区分は定数ファイル1つで決まる（今は入社済だけ）", () => {
    expect(NAME_STAGES).toEqual(nameStages.stages);
    expect(NAME_STAGES).toEqual(["入社済"]);
  });

  it("店舗ごとに、件数と同じ店舗の決め方（本通院→本通り院）で並べる。社員が先", () => {
    const m = peopleByStore(SNAP);
    expect(m.get("土橋院")!.map((p) => p.name)).toEqual(["架空 太郎", "架空 花子"]);
    expect(m.get("本通り院")!.map((p) => p.name)).toEqual(["架空 次郎"]);
    expect(m.has("本通院")).toBe(false);
    expect(m.has("店舗未定")).toBe(false);
  });

  it("写しに応募者の名前が混ざっていても出さない", () => {
    const snap = { ...SNAP, people: [...SNAP.people!, { name: "架空 応募者", store: "", hope: "", employment: "", stage: "事前ヒアリング待ち" }] };
    const all = [...peopleByStore(snap).values()].flat().map((p) => p.name);
    expect(all).not.toContain("架空 応募者");
  });

  it("名前の人数と件数の差を出す（古い写しは null）", () => {
    expect(peopleMismatch(SNAP)).toBe(0);
    expect(peopleMismatch({ ...SNAP, people: SNAP.people!.slice(1) })).toBe(-1);
    const { people: _p, ...old } = SNAP;
    expect(peopleMismatch(old)).toBeNull();
  });
});

describe("sync-recruit-summary.mjs の名前チェック", () => {
  const run = (snap: unknown) => {
    const dir = mkdtempSync(join(tmpdir(), "recruit-"));
    const f = join(dir, "cells.json");
    writeFileSync(f, JSON.stringify(snap));
    try {
      execFileSync("node", ["scripts/sync-recruit-summary.mjs", "--from-cells", f, "--check-only"], { stdio: "pipe" });
      return 0;
    } catch (e) {
      return (e as { status: number }).status;
    }
  };

  it("人数が合えば通る", () => {
    expect(run(SNAP)).toBe(0);
  });
  it("名前が1人足りないと止まる", () => {
    expect(run({ ...SNAP, people: SNAP.people!.slice(1) })).toBe(1);
  });
  it("応募者の名前が混ざると止まる", () => {
    const extra = { name: "架空 応募者", store: "", hope: "その他", employment: "", stage: "事前ヒアリング待ち" };
    expect(run({ ...SNAP, people: [...SNAP.people!, extra] })).toBe(1);
  });
});
