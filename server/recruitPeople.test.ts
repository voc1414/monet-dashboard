import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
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

  it("店舗ごとに、件数と同じ店舗の決め方（本通り院→本通院）で並べる。社員が先", () => {
    const m = peopleByStore(SNAP);
    expect(m.get("土橋院")!.map((p) => p.name)).toEqual(["架空 太郎", "架空 花子"]);
    expect(m.get("本通院")!.map((p) => p.name)).toEqual(["架空 次郎"]);
    expect(m.has("本通り院")).toBe(false);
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

describe("sync-recruit-summary.mjs の公開集計チェック", () => {
  // 公開同期は個人名を受け渡さない。承認済みの分類と件数を検証する。
  const { people: _people, ...aggregate } = SNAP;
  const fixture = {
    ...aggregate,
    fixtureTaxonomy: {
      store: ["土橋院", "本通り院"],
      hope: ["その他"],
      employment: ["パート", "正社員"],
      stage: ["入社済", "事前ヒアリング待ち"],
      oldStatus: [],
    },
  };
  const run = (snap: unknown) => {
    const dir = mkdtempSync(join(tmpdir(), "recruit-"));
    const f = join(dir, "cells.json");
    try {
      writeFileSync(f, JSON.stringify(snap));
      const output = execFileSync("node", ["scripts/sync-recruit-summary.mjs", "--from-cells", f, "--check-only"], { encoding: "utf8", stdio: "pipe" });
      return { status: 0, stdout: output };
    } catch (e) {
      const failed = e as { status: number | null; stderr: Buffer | string };
      return { status: failed.status, stderr: String(failed.stderr) };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };

  it("承認済み分類の合計が元の行数と合えば通る", () => {
    expect(run(fixture)).toMatchObject({ status: 0, stdout: expect.stringContaining("4行") });
  });
  it("集計件数が1件足りないと書き出さない", () => {
    expect(run({ ...fixture, cells: fixture.cells.slice(1) })).toMatchObject({ status: 1, stderr: expect.stringContaining("件数が合いません") });
  });
  it("承認されていない値や分類設定なしは拒否する", () => {
    const unreviewed = { ...fixture.cells[0], store: "架空 個人名" };
    for (const candidate of [
      { ...fixture, cells: [unreviewed, ...fixture.cells.slice(1)] },
      { ...fixture, fixtureTaxonomy: undefined },
    ]) {
      expect(run(candidate)).toMatchObject({ status: 1, stderr: expect.stringContaining("前回の公開用集計を保持") });
    }
  });
});
