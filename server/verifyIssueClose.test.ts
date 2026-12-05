import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ItemResult } from "../scripts/verify/compare";
import { closeAfterPublish } from "../scripts/verify/closeRecovered";
import {
  closeComment,
  closeDecision,
  closeRecoveredIssues,
  isBotResultIssue,
  issueBody,
  issueTitle,
  openIssueIfNeeded,
  type CloseInput,
  type GhRunner,
} from "../scripts/verify/issue";
import { VERIFY_ROW_IDS } from "../scripts/verify/items";
import { fetchPublishedJson, publishMatchDecision, rawLatestUrl, type FetchLike } from "../scripts/verify/publishCheck";

const CHECKED_AT = "2026-12-03T23:23:34.090Z"; // 12/4 08:23 JST
const NOW = new Date("2026-12-03T23:25:00.000Z");
const SHA = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const REPO = "owner/repo";

const allMatch = (): ItemResult[] => VERIFY_ROW_IDS.map((id) => ({ id, status: "match" as const }));
const withStatus = (overrides: Record<string, "mismatch" | "nodata">): ItemResult[] =>
  VERIFY_ROW_IDS.map((id) => ({ id, status: overrides[id] ?? ("match" as const) }));

function input(patch: Partial<CloseInput> = {}): CloseInput {
  return { production: true, runId: "46800000001", checkedAt: CHECKED_AT, now: NOW, items: allMatch(), expectedIds: VERIFY_ROW_IDS, unreadable: false, ...patch };
}

function publicFile(checkedAt = CHECKED_AT, items: ItemResult[] = allMatch()) {
  return { checkedAt, items: items.map((item) => ({ id: item.id, status: item.status })) };
}

type FakeIssue = { number: number; title: string; body: string; labels: { name: string }[]; state: "open" | "closed"; comments: string[]; reason?: string };

/** gh の最小のまね。Issue の一覧・作成・クローズだけを持つ。 */
function fakeGh(seed: FakeIssue[] = []) {
  const issues: FakeIssue[] = [...seed];
  const calls: string[][] = [];
  let next = Math.max(0, ...seed.map((i) => i.number)) + 1;
  const arg = (args: string[], name: string) => args[args.indexOf(name) + 1];
  const run: GhRunner = (args) => {
    calls.push(args);
    const [group, action] = args;
    if (group === "label") return { status: 0, stdout: "" };
    if (group === "issue" && action === "list") {
      const label = arg(args, "--label");
      const state = arg(args, "--state");
      const listed = issues.filter((i) => i.state === state && i.labels.some((l) => l.name === label));
      return { status: 0, stdout: JSON.stringify(listed.map((i) => ({ number: i.number, title: i.title, body: i.body, labels: i.labels }))) };
    }
    if (group === "issue" && action === "create") {
      issues.push({ number: next++, title: arg(args, "--title"), body: pendingBody.value, labels: [{ name: arg(args, "--label") }], state: "open", comments: [] });
      return { status: 0, stdout: "" };
    }
    if (group === "issue" && action === "close") {
      const issue = issues.find((i) => i.number === Number(args[2]));
      if (!issue) return { status: 1, stdout: "" };
      issue.state = "closed";
      issue.reason = arg(args, "--reason");
      issue.comments.push(arg(args, "--comment"));
      return { status: 0, stdout: "" };
    }
    return { status: 1, stdout: "" };
  };
  return { run, issues, calls };
}
const pendingBody = { value: "" };

function botIssue(number: number, items: ItemResult[], checkedAt = "2026-12-01T23:23:34.090Z"): FakeIssue {
  return { number, title: issueTitle("result"), body: issueBody(checkedAt, items, "result"), labels: [{ name: "verify" }], state: "open", comments: [] };
}

const NPS_BAD = withStatus({ "NPS-L1": "mismatch", "NPS-L2": "mismatch", "NPS-S1": "mismatch" });

beforeEach(() => {
  vi.stubEnv("GITHUB_REPOSITORY", "owner/repo");
  vi.stubEnv("GH_TOKEN", "dummy-not-a-real-token");
  vi.stubEnv("VERIFY_ISSUE", "1");
  vi.spyOn(console, "log").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("ずれIssueの自動クローズ：閉じてよい条件", () => {
  it("期待件数の出どころは VERIFY_ROW_IDS（今は99件）", () => {
    expect(VERIFY_ROW_IDS.length).toBe(99);
    expect(closeDecision(input())).toEqual({ ok: true });
  });

  it("本番の実行・実行IDあり・今日・全項目一致・不一致0・データなし0・読める、の全部が揃ったときだけ閉じる", () => {
    const reasons = (patch: Partial<CloseInput>) => {
      const d = closeDecision(input(patch));
      return d.ok ? "ok" : d.reason;
    };
    expect(reasons({ production: false })).toBe("not-production");
    expect(reasons({ runId: undefined })).toBe("no-run-id");
    expect(reasons({ runId: "abc" })).toBe("no-run-id");
    expect(reasons({ unreadable: true })).toBe("unreadable");
    expect(reasons({ checkedAt: "not-a-date" })).toBe("unreadable");
    expect(reasons({ now: new Date("2026-12-04T23:25:00.000Z") })).toBe("not-today"); // 前日の結果
    expect(reasons({ items: allMatch().slice(1) })).toBe("count"); // 98件
    expect(reasons({ items: [...allMatch(), { id: "H1", status: "match" as const }] })).toBe("count"); // 100件
    expect(reasons({ items: allMatch().map((i, n) => (n === 0 ? { id: "NPS-X1", status: "match" as const } : i)) })).toBe("ids");
    expect(reasons({ items: withStatus({ H1: "mismatch" }) })).toBe("mismatch");
    expect(reasons({ items: withStatus({ "G1.01": "nodata" }) })).toBe("nodata");
    expect(reasons({ expectedIds: [...VERIFY_ROW_IDS, "R99"] })).toBe("count");
  });

  it("日付は日本時間で比べる（UTCの日付が違っても、日本時間で同じ日なら今日）", () => {
    // 12/4 08:23 JST の結果を、同じ日の 23:59 JST（=UTC 14:59）に見る → 今日
    expect(closeDecision(input({ now: new Date("2026-12-04T14:59:00.000Z") })).ok).toBe(true);
    // 日本時間で翌日の 00:00 → 今日ではない
    expect(closeDecision(input({ now: new Date("2026-12-04T15:00:00.000Z") })).ok).toBe(false);
  });
});

describe("ずれIssueの自動クローズ：閉じる対象（ボットが作ったずれIssueだけ）", () => {
  it("ラベル verify・決まった題名・決まった本文のものだけを対象にする", () => {
    const good = botIssue(77, NPS_BAD);
    expect(isBotResultIssue(good, CHECKED_AT)).toBe(true);
    // いまの #77 と同じ本文
    expect(isBotResultIssue({ number: 77, title: "照合: 不一致またはデータなし", labels: [{ name: "verify" }], body: "checkedAt: 2026-11-30T23:23:32.559Z\nNPS-L1 mismatch\nNPS-L2 mismatch\nNPS-S1 mismatch\n" }, CHECKED_AT)).toBe(true);
    expect(isBotResultIssue({ ...good, labels: [{ name: "bug" }] }, CHECKED_AT)).toBe(false); // ラベル違い
    expect(isBotResultIssue({ ...good, labels: [] }, CHECKED_AT)).toBe(false);
    expect(isBotResultIssue({ ...good, title: "照合: ジョブ失敗" }, CHECKED_AT)).toBe(false); // ジョブ失敗は対象外
    expect(isBotResultIssue({ ...good, title: "NPSがおかしい" }, CHECKED_AT)).toBe(false); // 人が付けた題名
    expect(isBotResultIssue({ ...good, body: "メモ: 確認中\nNPS-L1 mismatch\n" }, CHECKED_AT)).toBe(false);
    expect(isBotResultIssue({ ...good, body: "checkedAt: 2026-11-30T23:23:32.559Z\nNPS-L1 mismatch\n人の書き足し\n" }, CHECKED_AT)).toBe(false);
    expect(isBotResultIssue({ ...good, body: "checkedAt: 2026-11-30T23:23:32.559Z\n" }, CHECKED_AT)).toBe(false); // 失敗行なし
    expect(isBotResultIssue({ ...good, body: "checkedAt: 2026-11-30T23:23:32.559Z\nNPS-X1 mismatch\n" }, CHECKED_AT)).toBe(false); // 知らないID
    expect(isBotResultIssue({ ...good, body: issueBody("2027-01-01T00:00:00.000Z", NPS_BAD, "result") }, CHECKED_AT)).toBe(false); // 今回より後の時刻
    expect(isBotResultIssue({ ...good, body: undefined }, CHECKED_AT)).toBe(false);
    expect(isBotResultIssue({ ...good, number: "77" }, CHECKED_AT)).toBe(false);
  });

  it("一致に戻った本番の実行で、ボットのずれIssueだけを閉じ、コメントに実行ID・日時・件数を書く", () => {
    const human: FakeIssue = { number: 5, title: "NPSの件", body: "メモ", labels: [{ name: "verify" }], state: "open", comments: [] };
    const jobFail: FakeIssue = { number: 6, title: "照合: ジョブ失敗", body: "checkedAt: 2026-12-01T00:00:00.000Z\njob fail\n", labels: [{ name: "verify" }], state: "open", comments: [] };
    const otherLabel: FakeIssue = { ...botIssue(7, NPS_BAD), labels: [{ name: "bug" }] };
    const target = botIssue(77, NPS_BAD);
    const gh = fakeGh([human, jobFail, otherLabel, target]);
    expect(closeRecoveredIssues(input(), gh.run)).toBe(1);
    expect(gh.issues.find((i) => i.number === 77)?.state).toBe("closed");
    for (const n of [5, 6, 7]) expect(gh.issues.find((i) => i.number === n)?.state).toBe("open");
    const closed = gh.issues.find((i) => i.number === 77)!;
    expect(closed.reason).toBe("completed");
    expect(closed.comments).toHaveLength(1);
    expect(closed.comments[0]).toContain("実行ID: 46800000001");
    expect(closed.comments[0]).toContain("2026-12-04 08:23 JST");
    expect(closed.comments[0]).toContain(CHECKED_AT);
    expect(closed.comments[0]).toContain("99項目中 99一致・不一致0・データなし0");
    expect(closeComment(input())).toBe(closed.comments[0]);
  });

  it("コメントには項目ID・件数・時刻・実行IDだけで、値や名前を書かない", () => {
    expect(closeComment(input())).not.toMatch(/[¥￥]|https?:|token|password/i);
  });
});

describe("ずれIssueの自動クローズ：閉じない実行（失敗・スキップ・途中終了）", () => {
  function expectNothingClosed(patch: Partial<CloseInput>, env?: () => void) {
    const gh = fakeGh([botIssue(77, NPS_BAD)]);
    env?.();
    expect(closeRecoveredIssues(input(patch), gh.run)).toBe(0);
    expect(gh.issues[0].state).toBe("open");
    expect(gh.calls.filter((c) => c[1] === "close")).toEqual([]);
  }

  it("不一致が1件でもあれば閉じない", () => expectNothingClosed({ items: withStatus({ "NPS-L1": "mismatch" }) }));
  it("データなしが1件でもあれば閉じない", () => expectNothingClosed({ items: withStatus({ "G2.05": "nodata" }) }));
  it("件数が期待と違えば閉じない（途中で止まった・項目が欠けた）", () => expectNothingClosed({ items: allMatch().slice(0, 50) }));
  it("結果が空（ジョブ失敗・読めなかった実行）なら閉じない", () => expectNothingClosed({ items: [] }));
  it("latest.json を読み直せなければ閉じない", () => expectNothingClosed({ unreadable: true }));
  it("前日の結果（今日の実行ではない）なら閉じない", () => expectNothingClosed({ now: new Date("2026-12-05T00:30:00.000Z") }));
  it("本番でない実行（手元・VERIFY_ISSUE なし）なら閉じない", () => expectNothingClosed({ production: false }));
  it("実行IDがなければ閉じない", () => expectNothingClosed({ runId: undefined }));
  it("リポジトリ名か認証が無ければ閉じない", () => {
    expectNothingClosed({}, () => vi.stubEnv("GH_TOKEN", ""));
    expectNothingClosed({}, () => vi.stubEnv("GITHUB_REPOSITORY", ""));
  });

  it("Issue一覧を読めない・壊れていたら何も閉じない", () => {
    const calls: string[][] = [];
    const bad: GhRunner = (args) => {
      calls.push(args);
      return args[1] === "list" ? { status: 1, stdout: "" } : { status: 0, stdout: "" };
    };
    expect(closeRecoveredIssues(input(), bad)).toBe(0);
    const broken: GhRunner = (args) => {
      calls.push(args);
      return args[1] === "list" ? { status: 0, stdout: "{not json" } : { status: 0, stdout: "" };
    };
    expect(closeRecoveredIssues(input(), broken)).toBe(0);
    const notArray: GhRunner = (args) => {
      calls.push(args);
      return args[1] === "list" ? { status: 0, stdout: "{}" } : { status: 0, stdout: "" };
    };
    expect(closeRecoveredIssues(input(), notArray)).toBe(0);
    expect(calls.filter((c) => c[1] === "close")).toEqual([]);
  });

  it("閉じる命令が失敗しても例外にせず、閉じた件数に数えない", () => {
    const failing: GhRunner = (args) => {
      if (args[1] === "list") return { status: 0, stdout: JSON.stringify([{ number: 77, title: issueTitle("result"), body: issueBody("2026-12-01T00:00:00.000Z", NPS_BAD, "result"), labels: [{ name: "verify" }] }]) };
      return { status: 1, stdout: "" };
    };
    expect(closeRecoveredIssues(input(), failing)).toBe(0);
  });

  it("閉じるのは verify ラベルの開いているIssueの一覧からだけ（読むのは一覧と閉じる命令だけで、作成・編集・削除はしない）", () => {
    const gh = fakeGh([botIssue(77, NPS_BAD)]);
    closeRecoveredIssues(input(), gh.run);
    const kinds = gh.calls.map((c) => `${c[0]} ${c[1]}`);
    expect(kinds).toEqual(["issue list", "issue close"]);
    const list = gh.calls[0];
    expect(list[list.indexOf("--label") + 1]).toBe("verify");
    expect(list[list.indexOf("--state") + 1]).toBe("open");
  });
});

describe("ずれIssueの自動クローズ：再発", () => {
  it("閉じたあとに同じずれが再発したら、新しいIssueが作られる（閉じっぱなしで検知が死なない）", () => {
    const gh = fakeGh();
    const record = (checkedAt: string, items: ItemResult[]) => {
      pendingBody.value = issueBody(checkedAt, items, "result");
      openIssueIfNeeded("result", checkedAt, items, gh.run);
    };
    // 1日目：不一致 → Issue #1。同じずれの再実行は重複しない
    record("2026-12-01T23:23:34.090Z", NPS_BAD);
    record("2026-12-02T03:00:00.000Z", NPS_BAD);
    expect(gh.issues.map((i) => [i.number, i.state])).toEqual([[1, "open"]]);
    // 2日目：全項目一致 → #1 を閉じる
    expect(closeRecoveredIssues(input({ checkedAt: "2026-12-02T23:23:34.090Z", now: new Date("2026-12-02T23:30:00.000Z") }), gh.run)).toBe(1);
    expect(gh.issues.map((i) => [i.number, i.state])).toEqual([[1, "closed"]]);
    // 3日目：同じずれが再発 → 開いているものが無いので #2 が新しく作られる
    record("2026-12-03T23:23:34.090Z", NPS_BAD);
    expect(gh.issues.map((i) => [i.number, i.state])).toEqual([[1, "closed"], [2, "open"]]);
    expect(gh.issues[1].labels).toEqual([{ name: "verify" }]);
    // 4日目：また一致 → #2 も閉じる
    expect(closeRecoveredIssues(input({ checkedAt: "2026-12-04T23:23:34.090Z", now: new Date("2026-12-04T23:30:00.000Z") }), gh.run)).toBe(1);
    expect(gh.issues.map((i) => i.state)).toEqual(["closed", "closed"]);
  });

  it("別のずれが出たときは、開いている別のIssueとは別に新しく作られる", () => {
    const gh = fakeGh([botIssue(77, NPS_BAD)]);
    const other = withStatus({ H1: "mismatch" });
    pendingBody.value = issueBody(CHECKED_AT, other, "result");
    openIssueIfNeeded("result", CHECKED_AT, other, gh.run);
    expect(gh.issues.filter((i) => i.state === "open").length).toBe(2);
  });
});

describe("ずれIssueの自動クローズ：公開確認（push した commit の raw）", () => {
  const expectedUrl = `https://raw.githubusercontent.com/${REPO}/${SHA}/client/public/verify/latest.json`;
  const localOk = publicFile();
  const publishedOk = publicFile();

  it("URL は sha を固定した raw で、branch 名や短い sha は受け付けない", () => {
    expect(rawLatestUrl(REPO, SHA)).toBe(expectedUrl);
    expect(rawLatestUrl(REPO, SHA.toUpperCase())).toBe(expectedUrl);
    expect(rawLatestUrl(REPO, "main")).toBeNull();
    expect(rawLatestUrl(REPO, "fd19eba")).toBeNull();
    expect(rawLatestUrl(REPO, "")).toBeNull();
    expect(rawLatestUrl("owner/repo/extra", SHA)).toBeNull();
    expect(rawLatestUrl("../evil/repo", SHA)).toBeNull();
  });

  it("push していない・sha が無い・取得失敗・中身が読めない・checkedAt や件数・状態が違うときは閉じない", () => {
    const base = { pushed: true, sha: SHA, local: localOk, published: publishedOk, fetchOk: true, expectedIds: VERIFY_ROW_IDS };
    expect(publishMatchDecision(base)).toEqual({ ok: true });
    expect(publishMatchDecision({ ...base, pushed: false }).reason).toBe("not-pushed");
    expect(publishMatchDecision({ ...base, sha: undefined }).reason).toBe("no-sha");
    expect(publishMatchDecision({ ...base, sha: "main" }).reason).toBe("no-sha");
    expect(publishMatchDecision({ ...base, fetchOk: false, published: null }).reason).toBe("fetch-failed");
    expect(publishMatchDecision({ ...base, fetchOk: true, published: null }).reason).toBe("unreadable");
    expect(publishMatchDecision({ ...base, local: null }).reason).toBe("unreadable");
    expect(publishMatchDecision({ ...base, published: publicFile("2026-12-01T23:23:34.090Z") }).reason).toBe("checkedAt");
    expect(publishMatchDecision({ ...base, published: publicFile(CHECKED_AT, withStatus({ "NPS-L1": "mismatch" })) }).reason).toBe("published");
    expect(publishMatchDecision({ ...base, published: publicFile(CHECKED_AT, allMatch().slice(1)) }).reason).toBe("published");
    expect(publishMatchDecision({ ...base, local: publicFile(CHECKED_AT, withStatus({ H1: "mismatch" })) }).reason).toBe("local");
  });

  it("HTTP 200 以外・通信失敗・JSON でないときは fetchOk にしない（認証ヘッダは付けない）", async () => {
    const seen: { url?: string; headers?: Record<string, string> } = {};
    const ok: FetchLike = async (url, init) => {
      seen.url = url;
      seen.headers = init?.headers;
      return { status: 200, text: async () => JSON.stringify(publishedOk) };
    };
    const got = await fetchPublishedJson(expectedUrl, ok);
    expect(got.ok).toBe(true);
    expect(seen.url).toBe(expectedUrl);
    expect(JSON.stringify(seen.headers ?? {})).not.toMatch(/authorization/i);
    expect((await fetchPublishedJson(expectedUrl, async () => ({ status: 404, text: async () => "no" }))).ok).toBe(false);
    expect((await fetchPublishedJson(expectedUrl, async () => ({ status: 500, text: async () => "x" }))).ok).toBe(false);
    expect((await fetchPublishedJson(expectedUrl, async () => { throw new Error("net"); })).ok).toBe(false);
    expect((await fetchPublishedJson(expectedUrl, async () => ({ status: 200, text: async () => "{not json" }))).ok).toBe(false);
  });
});

describe("ずれIssueの自動クローズ：push のあと公開結果を確かめてから閉じる", () => {
  function withLocal(data: unknown, fn: (path: string) => Promise<void> | void) {
    const dir = mkdtempSync(join(tmpdir(), "verify-close-"));
    const path = join(dir, "latest.json");
    writeFileSync(path, JSON.stringify(data));
    const done = Promise.resolve(fn(path));
    return done.finally(() => rmSync(dir, { recursive: true, force: true }));
  }

  function fetchBody(body: unknown, status = 200): FetchLike {
    return async () => ({ status, text: async () => (typeof body === "string" ? body : JSON.stringify(body)) });
  }

  const args = (path: string, patch: Record<string, unknown> = {}) => ({
    production: true as const,
    runId: "46800000001",
    now: NOW,
    pushed: true,
    sha: SHA,
    repo: REPO,
    localPath: path,
    fetchImpl: fetchBody(publicFile()),
    ...patch,
  });

  it("push 成功・公開 raw が今回の結果（checkedAt 一致・99件すべて match・ID集合一致）のときだけ閉じる", async () => {
    await withLocal(publicFile(), async (path) => {
      const gh = fakeGh([botIssue(77, NPS_BAD)]);
      const captured: string[] = [];
      const fetchImpl: FetchLike = async (url, init) => {
        captured.push(url);
        expect(JSON.stringify(init?.headers ?? {})).not.toMatch(/authorization/i);
        return { status: 200, text: async () => JSON.stringify(publicFile()) };
      };
      expect(await closeAfterPublish({ ...args(path), fetchImpl, gh: gh.run })).toBe(1);
      expect(gh.issues[0].state).toBe("closed");
      expect(captured).toEqual([`https://raw.githubusercontent.com/${REPO}/${SHA}/client/public/verify/latest.json`]);
      expect(gh.issues[0].comments[0]).toContain("実行ID: 46800000001");
      expect(gh.issues[0].comments[0]).toContain("99項目中 99一致");
    });
  });

  it("push していない（失敗・変更なしで push しなかった）ときは、公開が読めても閉じない", async () => {
    await withLocal(publicFile(), async (path) => {
      const gh = fakeGh([botIssue(77, NPS_BAD)]);
      expect(await closeAfterPublish({ ...args(path), pushed: false, gh: gh.run })).toBe(0);
      expect(gh.issues[0].state).toBe("open");
      expect(gh.calls.filter((c) => c[1] === "close")).toEqual([]);
    });
  });

  it("公開の読み直しに失敗したら閉じない（404・通信失敗・JSON でない）", async () => {
    await withLocal(publicFile(), async (path) => {
      for (const fetchImpl of [fetchBody("no", 404), fetchBody("{not", 200), (async () => { throw new Error("net"); }) as FetchLike]) {
        const gh = fakeGh([botIssue(77, NPS_BAD)]);
        expect(await closeAfterPublish({ ...args(path), fetchImpl, gh: gh.run })).toBe(0);
        expect(gh.issues[0].state).toBe("open");
        expect(gh.calls.filter((c) => c[1] === "close")).toEqual([]);
      }
    });
  });

  it("公開された中身が今回の結果と違うときは閉じない（古い Pages のような checkedAt のずれ・不一致が残っている）", async () => {
    await withLocal(publicFile(), async (path) => {
      const stale = publicFile("2026-12-01T23:23:34.090Z"); // 昨日の checkedAt（Pages の反映遅れを想定）
      const stillBad = JSON.parse(readFileSync("server/fixtures/verify_latest_20261201_0825.json", "utf8"));
      for (const body of [stale, stillBad, publicFile(CHECKED_AT, withStatus({ H1: "mismatch" })), publicFile(CHECKED_AT, allMatch().slice(0, 98))]) {
        const gh = fakeGh([botIssue(77, NPS_BAD)]);
        expect(await closeAfterPublish({ ...args(path), fetchImpl: fetchBody(body), gh: gh.run })).toBe(0);
        expect(gh.issues[0].state).toBe("open");
      }
    });
  });

  it("sha が不正なときは URL を組まず、取得も閉じる命令もしない", async () => {
    await withLocal(publicFile(), async (path) => {
      const gh = fakeGh([botIssue(77, NPS_BAD)]);
      const fetchImpl: FetchLike = async () => {
        throw new Error("must not fetch");
      };
      expect(await closeAfterPublish({ ...args(path), sha: "main", fetchImpl, gh: gh.run })).toBe(0);
      expect(gh.calls).toEqual([]);
    });
  });
});

describe("ずれIssueの自動クローズ：ワークフローのつなぎ方（閉じるのは push のあと）", () => {
  it("run.ts は Issue を開くだけで、閉じる処理は呼ばない", () => {
    const run = readFileSync("scripts/verify/run.ts", "utf8");
    expect(run).toContain('openIssueIfNeeded("result"');
    expect(run).not.toContain("closeRecoveredIssues");
    expect(run).not.toContain("closeAfterPublish");
    const catchBlock = run.slice(run.indexOf("main().catch"));
    expect(catchBlock).toContain('openIssueIfNeeded("job"');
  });

  it("verify.yml は push 成功のあとに closeRecovered.ts を呼び、sha を渡す。push していないときは呼ばない", () => {
    const yml = readFileSync(".github/workflows/verify.yml", "utf8");
    const saveAt = yml.indexOf("scripts/verify/publish-result.mjs");
    const closeAt = yml.indexOf("scripts/verify/closeRecovered.ts");
    const save = readFileSync("scripts/verify/publish-result.mjs", "utf8");
    const pushAt = save.indexOf(`git(["push", "origin", \`${"$"}{sha}:refs/heads/main\`])`);
    expect(saveAt).toBeGreaterThan(0);
    expect(closeAt).toBeGreaterThan(saveAt);
    expect(pushAt).toBeGreaterThan(0);
    expect(save.indexOf("pushed = sha", pushAt)).toBeGreaterThan(pushAt);
    expect(save).toContain("checkedAt(published) >= time");
    expect(save).toContain("GITHUB_OUTPUT");
    expect(yml).toContain("VERIFY_PUBLISH_SHA: ${{ steps.save.outputs.sha }}");
    expect(yml).toContain("VERIFY_PUSHED: \"1\"");
    expect(yml).toContain("steps.save.outputs.pushed == 'true'");
    // 照合ステップ（run.ts）より後
    expect(closeAt).toBeGreaterThan(yml.indexOf("scripts/verify/run.ts"));
  });

  it("closeRecovered.ts の本番判定は VERIFY_ISSUE=1 かつ GitHub Actions 上、公開確認は sha 固定の raw", () => {
    const src = readFileSync("scripts/verify/closeRecovered.ts", "utf8");
    expect(src).toContain('process.env.VERIFY_ISSUE === "1" && process.env.GITHUB_ACTIONS === "true"');
    expect(src).toContain("process.env.GITHUB_RUN_ID");
    expect(src).toContain('process.env.VERIFY_PUSHED === "1"');
    expect(src).toContain("process.env.VERIFY_PUBLISH_SHA");
    expect(src).toContain("rawLatestUrl");
    expect(src).toContain("publishMatchDecision");
  });
});

describe("ずれIssueの自動クローズ：Issue #77 の実物（2026-12-02 に読んだ内容）", () => {
  /**
   * GitHub API で #77 を読んだ結果（このテストを書いた時点）。操作はしていない。
   * state: open / title: 照合: 不一致またはデータなし / labels: verify /
   * user: github-actions[bot] / created_at: 2026-11-30T23:25:04Z
   * body は次の文字列そのもの（末尾の改行を含む）。
   */
  const live = {
    number: 77,
    title: "照合: 不一致またはデータなし",
    labels: [{ name: "verify" }],
    body: "checkedAt: 2026-11-30T23:23:32.559Z\nNPS-L1 mismatch\nNPS-L2 mismatch\nNPS-S1 mismatch\n",
  };

  it("ラベル verify・題名・bot本文形式の判定に当たる（12/2 08:23 の checkedAt を今回として）", () => {
    expect(isBotResultIssue(live, "2026-12-01T23:23:34.090Z")).toBe(true);
    expect(isBotResultIssue(live, "2026-11-30T23:23:32.559Z")).toBe(true);
  });
});
