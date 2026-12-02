/**
 * 席数・理想の編集と R18。
 * 合言葉はプレースホルダだけを使う（実在の合言葉は書かない）。
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RecruitIdealEditor } from "../client/src/components/RecruitIdealEditor";
import { RecruitStoreDetail, idealEditorValues } from "../client/src/components/RecruitStoreDialog";
import {
  IDEAL_PREP_MESSAGE,
  IDEAL_SAVE_FAIL,
  IDEAL_SAVE_NOTE,
  IDEAL_SAVE_OK,
  changedColumns,
  idealSyncReady,
  idealSyncUrl,
  parseIdealInput,
  passphraseAfterSend,
  postIdealChange,
  savedRecord,
  type IdealValues,
} from "../client/src/lib/idealSync";
import { slotsForStore } from "../client/src/lib/recruitHeadcount";
import type { EmpCount, StoreRow } from "../client/src/lib/recruitSummary";
import { evaluate } from "../scripts/verify/evaluate";
import { evaluateIdealSaved, parseIdealSaveLog, readIdealSaveLog, type IdealStoreNow } from "../scripts/verify/idealSync";
import { VERIFY_GROUPS, VERIFY_ROW_IDS } from "../scripts/verify/items";

const OK = "PLACEHOLDER_OK";
const NG = "PLACEHOLDER_NG";
const BEFORE: IdealValues = { seats: 4, idealStaff: 3, idealPart: null };

const zero = (): EmpCount => ({ 社員: 0, 正社員: 0, 時短: 0, 日短: 0, パート: 0, 未設定: 0, total: 0 });
function row(store: string): StoreRow {
  return {
    store,
    active: zero(),
    planned: zero(),
    selecting: 0,
    selectingByStage: {},
    plannedByStage: {},
    naitei: 0,
    other: {},
    activeNotOnDashboard: 0,
    rowTotal: 0,
  };
}

function filesExceptTests(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === "dist" || name === ".git") continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) filesExceptTests(path, out);
    else if (/\.(ts|tsx|js|jsx|json|yml|yaml|csv|md|html)$/.test(name) && !name.endsWith(".test.ts")) out.push(path);
  }
  return out;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("席数・理想の送信", () => {
  it("自動は null。0〜99 だけ通し、変わった列だけを記録する", () => {
    expect(parseIdealInput("")).toBe(null);
    expect(parseIdealInput("0")).toBe(0);
    expect(parseIdealInput("99")).toBe(99);
    expect(parseIdealInput(" 8 ")).toBe(8);
    expect(parseIdealInput("100")).toBe("invalid");
    expect(parseIdealInput("-1")).toBe("invalid");
    expect(parseIdealInput("1.5")).toBe("invalid");
    expect(changedColumns(BEFORE, BEFORE)).toEqual({});
    expect(changedColumns(BEFORE, { ...BEFORE, idealStaff: null })).toEqual({ idealStaff: null });
    expect(changedColumns(BEFORE, { ...BEFORE, seats: 0, idealPart: 2 })).toEqual({ seats: 0, idealPart: 2 });
    expect(savedRecord({ idealStaff: null })).toEqual({ idealStaff: null });
    expect(savedRecord({ seats: 4 })).not.toHaveProperty("passphrase");
    const auto = slotsForStore(row("テスト院"), { name: "テスト院", seats: 6, idealStaff: null, idealPart: null });
    expect(idealEditorValues(auto)).toEqual({ seats: 6, idealStaff: null, idealPart: null });
    const manual = slotsForStore(row("テスト院"), { name: "テスト院", seats: 6, idealStaff: 4, idealPart: 0 });
    expect(idealEditorValues(manual)).toEqual({ seats: 6, idealStaff: 4, idealPart: 0 });
  });

  it("url が空のあいだは準備中で、編集ボタンも合言葉欄も出さない", () => {
    expect(idealSyncUrl("")).toBe("");
    expect(idealSyncReady("")).toBe(false);
    const html = renderToStaticMarkup(createElement(RecruitIdealEditor, {
      store: "テスト院",
      values: BEFORE,
      url: "",
    }));
    expect(html).toContain(IDEAL_PREP_MESSAGE);
    expect(html).not.toContain("席数・理想を変える");
    expect(html).not.toContain("合言葉");
    expect(html).not.toContain(IDEAL_SAVE_NOTE);
    expect(html).not.toContain("30分");
  });

  it("設定の url が入っていると席数・理想を変えるから保存できる", async () => {
    const url = idealSyncUrl();
    expect(url).toBe("https://script.google.com/macros/s/AKfycbz7iMf7M4LIZajJ_ZAQVmu3vB6LzQrqsRGPoEWzOZ_GOTNsGBNkBQczDKyxGtSCFcZ80g/exec");
    expect(JSON.parse(readFileSync("client/src/data/idealSync.json", "utf8")).url).toBe(url);
    expect(idealSyncReady()).toBe(true);
    const closed = renderToStaticMarkup(createElement(RecruitIdealEditor, {
      store: "テスト院",
      values: BEFORE,
    }));
    expect(closed).toContain("席数・理想を変える");
    expect(closed).toContain(IDEAL_SAVE_NOTE);
    expect(closed).not.toContain(IDEAL_PREP_MESSAGE);
    expect(closed).not.toContain("30分");
    const open = renderToStaticMarkup(createElement(RecruitIdealEditor, {
      store: "テスト院",
      values: BEFORE,
      startOpen: true,
    }));
    expect(open).toContain("ideal-sync-passphrase");
    expect(open).toContain("ideal-sync-save");
    expect(open).not.toContain(OK);
    const detail = renderToStaticMarkup(createElement(RecruitStoreDetail, {
      row: row("テスト院"),
      slots: slotsForStore(row("テスト院"), { name: "テスト院", seats: 6, idealStaff: null, idealPart: null }),
    }));
    expect(detail).toContain("6名（席数6×1）");
    expect(detail).toContain("席数・理想を変える");
    expect(detail).not.toContain(IDEAL_PREP_MESSAGE);
    const undecided = renderToStaticMarkup(createElement(RecruitStoreDetail, {
      row: row("店舗未定"),
      slots: slotsForStore(row("店舗未定"), { name: "店舗未定", seats: null, idealStaff: null, idealPart: null }),
    }));
    expect(undecided).not.toContain("席数・理想を変える");
    let called = "";
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const result = await postIdealChange({
      url,
      store: "テスト院",
      saved: changedColumns(BEFORE, { ...BEFORE, seats: 5 }),
      passphrase: OK,
      fetchImpl: async (target, init) => {
        called = String(target);
        const body = JSON.parse(String(init?.body ?? "{}")) as { saved?: { seats?: number }; passphrase?: string };
        expect(body.saved).toEqual({ seats: 5 });
        expect(body.passphrase).toBe(OK);
        return { ok: true, arrayBuffer: async () => new TextEncoder().encode(`ok ${OK}`).buffer };
      },
    });
    expect(called).toBe(url);
    expect(result).toEqual({ ok: true, message: IDEAL_SAVE_OK });
    expect(result.message).not.toContain(OK);
    expect(log.mock.calls.flat().join(" ")).not.toContain(OK);
  });

  it("url があるときは説明が数分後で、開くと合言葉欄が出る", () => {
    const closed = renderToStaticMarkup(createElement(RecruitIdealEditor, {
      store: "テスト院",
      values: BEFORE,
      url: "https://example.test/hook",
    }));
    expect(closed).toContain("席数・理想を変える");
    expect(closed).toContain(IDEAL_SAVE_NOTE);
    expect(closed).not.toContain("30分");
    expect(closed).not.toContain("ideal-sync-passphrase");
    const open = renderToStaticMarkup(createElement(RecruitIdealEditor, {
      store: "テスト院",
      values: BEFORE,
      url: "https://example.test/hook",
      startOpen: true,
    }));
    expect(open).toContain("ideal-sync-passphrase");
    expect(open).toContain("合言葉");
    expect(open).toContain(IDEAL_SAVE_NOTE);
    expect(open).not.toContain(OK);
    expect(open).not.toContain(NG);
  });

  it("合言葉欄も合言葉も保存しない。送ったあとは空。エラー文に合言葉を出さない", async () => {
    expect(passphraseAfterSend()).toBe("");
    const editor = readFileSync("client/src/components/RecruitIdealEditor.tsx", "utf8");
    expect(editor).toContain("setPassphrase(passphraseAfterSend())");
    expect(editor).not.toContain("name=");
    const seen: { url: string; body: string }[] = [];
    const wrong = await postIdealChange({
      url: "https://example.test/hook",
      store: "テスト院",
      saved: changedColumns(BEFORE, { ...BEFORE, seats: 5 }),
      passphrase: NG,
      fetchImpl: async (url, init) => {
        seen.push({ url: String(url), body: String(init?.body ?? "") });
        return { ok: false, arrayBuffer: async () => new TextEncoder().encode(`no ${NG}`).buffer };
      },
    });
    expect(wrong).toEqual({ ok: false, message: IDEAL_SAVE_FAIL });
    expect(wrong.message).not.toContain(NG);
    const right = await postIdealChange({
      url: "https://example.test/hook",
      store: "テスト院",
      saved: { idealStaff: null },
      passphrase: OK,
      fetchImpl: async () => ({ ok: true, arrayBuffer: async () => new TextEncoder().encode(`ok ${OK}`).buffer }),
    });
    expect(right).toEqual({ ok: true, message: IDEAL_SAVE_OK });
    expect(right.message).not.toContain(OK);
    const sent = JSON.parse(seen[0].body) as { saved: IdealValues; passphrase: string };
    expect(sent.saved).toEqual({ seats: 5 });
    expect(JSON.stringify(sent.saved)).not.toContain(NG);
    expect(seen[0].url).toBe("https://example.test/hook");
    expect(seen[0].url).not.toContain(NG);
  });

  it("合言葉はリポ・画面コード・latest.json・エラー文に無く、storage と URL に残さない", async () => {
    const hits = filesExceptTests(".").filter((path) => {
      const text = readFileSync(path, "utf8");
      return text.includes(OK) || text.includes(NG);
    });
    expect(hits).toEqual([]);
    const latest = readFileSync("client/public/verify/latest.json", "utf8");
    expect(latest).not.toContain(OK);
    expect(latest).not.toContain(NG);
    const editor = readFileSync("client/src/components/RecruitIdealEditor.tsx", "utf8");
    const lib = readFileSync("client/src/lib/idealSync.ts", "utf8");
    for (const src of [editor, lib]) {
      expect(src).not.toMatch(/(?:window\.)?localStorage\s*\.|(?:window\.)?sessionStorage\s*\./);
      expect(src).not.toMatch(/URLSearchParams|location\.(href|search|hash)\s*=|history\.(pushState|replaceState)/);
    }
    const local: string[] = [];
    const session: string[] = [];
    vi.stubGlobal("localStorage", { setItem: (k: string, v: string) => local.push(`${k}=${v}`), getItem: () => null });
    vi.stubGlobal("sessionStorage", { setItem: (k: string, v: string) => session.push(`${k}=${v}`), getItem: () => null });
    const result = await postIdealChange({
      url: "https://example.test/hook?x=1",
      store: "テスト院",
      saved: { seats: 4 },
      passphrase: OK,
      fetchImpl: async (url) => {
        expect(String(url)).not.toContain(OK);
        return { ok: false, arrayBuffer: async () => new ArrayBuffer(0) };
      },
    });
    expect(result.message).not.toContain(OK);
    expect(local).toEqual([]);
    expect(session).toEqual([]);
    expect(passphraseAfterSend()).toBe("");
  });
});

describe("R18 保存記録と Notion の今の値", () => {
  const now = (patch: Partial<IdealStoreNow> = {}): IdealStoreNow => ({
    name: "STORE_TOKEN",
    seats: 4,
    idealStaff: null,
    idealPart: 2,
    editedAt: "2026-12-02T00:00:00.000Z",
    ...patch,
  });
  const saved = (fields: { seats?: number | null; idealStaff?: number | null; idealPart?: number | null }, at = "2026-12-02T00:00:00.000Z") => ({
    at,
    store: "STORE_TOKEN",
    saved: fields,
  });

  it("記録が無い・URL 未設定は nodata、0 行は match、最後の saved と比べ、保存後の修正列は外す", async () => {
    expect(evaluateIdealSaved(null, [now()]).status).toBe("nodata");
    expect(evaluateIdealSaved([], [now()]).status).toBe("match");
    expect(evaluateIdealSaved([], null).status).toBe("match");
    vi.stubEnv("IDEAL_SYNC_LOG_URL", "");
    expect(await readIdealSaveLog()).toBeNull();

    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const unreadable = await readIdealSaveLog("https://example.test/log", async () => ({
      ok: false,
      status: 500,
      arrayBuffer: async () => new TextEncoder().encode(`${OK} STORE_TOKEN 77`).buffer,
      json: async () => ({}),
    }) as Response);
    expect(unreadable).toBeNull();
    expect(log.mock.calls.flat().join(" ")).not.toContain(OK);
    expect(log.mock.calls.flat().join(" ")).not.toContain("STORE_TOKEN");
    expect(log.mock.calls.flat().join(" ")).not.toContain("77");

    const empty = await readIdealSaveLog("https://example.test/log", async () => ({
      ok: true,
      status: 200,
      json: async () => [],
    }) as Response);
    expect(empty).toEqual([]);

    const parsed = parseIdealSaveLog([{
      at: "2026-12-02T00:00:00.000Z",
      store: "STORE_TOKEN",
      saved: { seats: 4 },
      passphrase: OK,
    }]);
    expect(parsed).toEqual([{ at: "2026-12-02T00:00:00.000Z", store: "STORE_TOKEN", saved: { seats: 4 } }]);
    expect(JSON.stringify(parsed)).not.toContain(OK);

    expect(evaluateIdealSaved([saved({ seats: 4, idealStaff: null })], [now()]).status).toBe("match");
    expect(evaluateIdealSaved([saved({ seats: 77 })], [now()]).status).toBe("mismatch");
    expect(evaluateIdealSaved(
      [saved({ seats: 77 }, "2026-12-02T00:00:00.000Z")],
      [now({ seats: 3, editedAt: "2026-12-02T01:00:00.000Z" })],
    ).status).toBe("match");
    const older = evaluateIdealSaved(
      [{ at: "2026-12-02T02:00:00.000Z", store: "STORE_TOKEN", saved: { idealPart: 9 } }],
      [now({ editedAt: "2026-12-02T01:00:00.000Z" })],
    );
    expect(older.status).toBe("mismatch");
    expect(JSON.stringify(older)).not.toContain("STORE_TOKEN");
    expect(JSON.stringify(older)).not.toContain("idealPart");

    const items = evaluate(
      {
        stores: [{ name: "STORE_TOKEN", area: "東エリア", openedOn: "2020-01-01", seats: 4, idealStaff: null, idealPart: 2 }],
        tasks: [],
        gbp: [],
      },
      { storeCount: null, syncedAt: null, gbp: null, tasks: null },
      new Date("2026-12-02T03:00:00.000Z"),
    );
    expect(items.map((item) => item.id)).not.toContain("R18");
    expect(items).toHaveLength(99);
    expect(items.filter((item) => item.id === "R15")).toHaveLength(1);
    expect(items.find((item) => item.id === "NPS-L1")?.status).toBe("nodata");
    expect(JSON.stringify(items)).not.toContain("STORE_TOKEN");
  });

  it("照合対象は 99 のまま。R18 は items.csv だけで、ジョブの一覧には入らない", () => {
    expect(VERIFY_ROW_IDS).toHaveLength(99);
    expect(VERIFY_ROW_IDS).not.toContain("R18");
    expect(VERIFY_GROUPS).not.toContain("R18");
    expect(VERIFY_ROW_IDS.at(-1)).toBe("NPS-S1");
    const itemsTs = readFileSync("scripts/verify/items.ts", "utf8");
    const evaluateTs = readFileSync("scripts/verify/evaluate.ts", "utf8");
    const notionTs = readFileSync("scripts/verify/notion.ts", "utf8");
    const runTs = readFileSync("scripts/verify/run.ts", "utf8");
    expect(itemsTs).not.toMatch(/readFile|from ["'].*items\.csv/);
    expect(evaluateTs).not.toContain("evaluateIdealSaved");
    expect(evaluateTs).not.toContain("R18");
    expect(notionTs).not.toContain("readIdealSaveLog");
    expect(runTs).not.toContain("R18");
    const csv = readFileSync("scripts/verify/items.csv", "utf8").trim().split("\n");
    expect(csv).toHaveLength(2);
    expect(csv[1]?.startsWith("R18,")).toBe(true);
    expect(csv[1]).toContain("分母148→149。画面入りの日に足す。照合対象には GAS が R18 を出してから入れる");
    expect(csv.join("\n")).not.toContain("142→143");
    expect(readFileSync("scripts/verify/idealSync.ts", "utf8")).toContain('method: "GET"');
    expect(readFileSync("scripts/verify/idealSync.ts", "utf8")).not.toMatch(/PATCH|"POST"/);
    expect(readFileSync(".github/workflows/sync-tasks.yml", "utf8")).not.toContain("repository_dispatch");
  });
});
