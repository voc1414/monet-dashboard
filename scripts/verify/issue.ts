/**
 * 不一致・データなし・ジョブ失敗のとき、同じ内容の Issue が開いていなければ作る。
 * 本文は項目ID・状態・時刻だけ。時刻が違うだけの再実行は重複にしない。
 * 全項目が一致に戻った実行では、ボットが作った「不一致またはデータなし」の Issue だけを閉じる（closeRecoveredIssues）。
 * 閉じるのは verify.yml が latest.json の push に成功し、その commit の raw を読み直して一致を確かめたあと（closeRecovered.ts）。
 * 閉じたあとに同じずれが起きたら、開いている Issue が無いので、新しい Issue を作る（再オープンはしない）。
 */

import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { VERIFY_ID_RE } from "../../client/src/lib/verifyFreshness";
import type { ItemResult } from "./compare";

export function failureKey(items: ItemResult[], kind: "result" | "job"): string {
  if (kind === "job") return "job fail";
  return items
    .filter((item) => item.status !== "match")
    .map((item) => `${item.id} ${item.status}`)
    .sort()
    .join("\n");
}

export function issueBody(checkedAt: string, items: ItemResult[], kind: "result" | "job"): string {
  const lines = failureKey(items, kind).split("\n").filter(Boolean);
  return [`checkedAt: ${checkedAt}`, ...lines, ""].join("\n");
}

export function issueTitle(kind: "result" | "job"): string {
  return kind === "job" ? "照合: ジョブ失敗" : "照合: 不一致またはデータなし";
}

export function keyFromBody(body: string): string {
  return body
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("checkedAt:"))
    .sort()
    .join("\n");
}

export type GhResult = { status: number; stdout: string };
export type GhRunner = (args: string[]) => GhResult;

function gh(args: string[]): GhResult {
  const result = spawnSync("gh", args, { encoding: "utf8" });
  return { status: result.status ?? 1, stdout: result.stdout ?? "" };
}

export function openIssueIfNeeded(kind: "result" | "job", checkedAt: string, items: ItemResult[], run: GhRunner = gh): void {
  if (process.env.VERIFY_ISSUE !== "1") {
    console.log("issue-skipped");
    return;
  }
  const repo = process.env.GITHUB_REPOSITORY;
  if (!repo || !process.env.GH_TOKEN) {
    console.log("issue-create-failed");
    return;
  }
  const body = issueBody(checkedAt, items, kind);
  const key = failureKey(items, kind);
  const listed = run(["issue", "list", "--repo", repo, "--label", "verify", "--state", "open", "--limit", "50", "--json", "body"]);
  if (listed.status === 0) {
    try {
      const existing = JSON.parse(listed.stdout) as { body?: string }[];
      if (existing.some((issue) => keyFromBody(issue.body || "") === key)) {
        console.log("issue-exists");
        return;
      }
    } catch {
      console.log("issue-create-failed");
      return;
    }
  }
  run(["label", "create", "verify", "--repo", repo, "--color", "B60205", "--description", "照合", "--force"]);
  const dir = mkdtempSync(join(tmpdir(), "verify-issue-"));
  try {
    const file = join(dir, "body.txt");
    writeFileSync(file, body, { mode: 0o600 });
    const created = run(["issue", "create", "--repo", repo, "--title", issueTitle(kind), "--label", "verify", "--body-file", file]);
    console.log(created.status === 0 ? "issue-created" : "issue-create-failed");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/* ------------------------------------------------------------------ */
/* 全項目が一致に戻ったら、ボットが作ったずれ Issue を閉じる                      */
/* ------------------------------------------------------------------ */

export type CloseInput = {
  /** 本番の実行か（VERIFY_ISSUE=1 は verify.yml だけが付ける。手元の実行では付かない） */
  production: boolean;
  /** GitHub Actions の実行ID（GITHUB_RUN_ID）。コメントに書く */
  runId: string | undefined;
  checkedAt: string;
  now: Date;
  items: ItemResult[];
  /** 期待する項目ID。出どころは items.ts の VERIFY_ROW_IDS（公開JSONの出力条件 publicText と同じ一覧） */
  expectedIds: readonly string[];
  /** 書いた latest.json を、画面・定時起動と同じ決まりで読み直せなかったか */
  unreadable: boolean;
};

export type CloseDecision = { ok: true } | { ok: false; reason: string };

function jstDay(ms: number): string {
  return new Date(ms + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** 閉じてよいのは、すべての条件が揃ったときだけ。1つでも欠けたら、理由の記号を返して閉じない。 */
export function closeDecision(input: CloseInput): CloseDecision {
  if (!input.production) return { ok: false, reason: "not-production" };
  if (!input.runId || !/^\d+$/.test(input.runId)) return { ok: false, reason: "no-run-id" };
  if (input.unreadable) return { ok: false, reason: "unreadable" };
  const checkedMs = Date.parse(input.checkedAt);
  if (Number.isNaN(checkedMs)) return { ok: false, reason: "unreadable" };
  if (jstDay(checkedMs) !== jstDay(input.now.getTime())) return { ok: false, reason: "not-today" };
  if (input.items.length !== input.expectedIds.length) return { ok: false, reason: "count" };
  const ids = input.items.map((item) => item.id).sort();
  const expected = [...input.expectedIds].sort();
  if (ids.some((id, index) => id !== expected[index])) return { ok: false, reason: "ids" };
  if (input.items.some((item) => item.status === "mismatch")) return { ok: false, reason: "mismatch" };
  if (input.items.some((item) => item.status === "nodata")) return { ok: false, reason: "nodata" };
  if (input.items.some((item) => item.status !== "match")) return { ok: false, reason: "status" };
  return { ok: true };
}

export type ListedIssue = { number?: unknown; title?: unknown; body?: unknown; labels?: unknown };

const FAILURE_LINE = /^(\S+) (mismatch|nodata)$/;

/**
 * このジョブ（openIssueIfNeeded）が作った「不一致またはデータなし」の Issue か。
 * ラベル verify・決まった題名・決まった本文（1行目 checkedAt、あとは「項目ID mismatch|nodata」だけ）を全部満たすものに限る。
 * 人が作った Issue や、ジョブ失敗の Issue（題名が違う）は対象にしない。
 */
export function isBotResultIssue(issue: ListedIssue, currentCheckedAt: string): issue is { number: number; title: string; body: string; labels: unknown } {
  if (typeof issue.number !== "number" || !Number.isInteger(issue.number)) return false;
  if (issue.title !== issueTitle("result")) return false;
  if (typeof issue.body !== "string") return false;
  const labels = Array.isArray(issue.labels) ? issue.labels : [];
  if (!labels.some((label) => (label as { name?: unknown } | null)?.name === "verify")) return false;
  const lines = issue.body.replace(/\r\n/g, "\n").split("\n").map((line) => line.trim()).filter(Boolean);
  const first = lines[0] ?? "";
  if (!first.startsWith("checkedAt: ")) return false;
  const issueAt = Date.parse(first.slice("checkedAt: ".length));
  if (Number.isNaN(issueAt) || issueAt > Date.parse(currentCheckedAt)) return false;
  const rest = lines.slice(1);
  if (rest.length === 0) return false;
  return rest.every((line) => {
    const m = FAILURE_LINE.exec(line);
    return !!m && VERIFY_ID_RE.test(m[1]);
  });
}

export function closeComment(input: CloseInput): string {
  const total = input.items.length;
  const match = input.items.filter((item) => item.status === "match").length;
  const jst = new Date(Date.parse(input.checkedAt) + 9 * 60 * 60 * 1000).toISOString().slice(0, 16).replace("T", " ");
  return [
    "自動クローズ: 照合が全項目一致に戻りました。",
    `実行ID: ${input.runId}`,
    `照合時刻: ${jst} JST（checkedAt ${input.checkedAt}）`,
    `件数: ${total}項目中 ${match}一致・不一致0・データなし0`,
    "",
  ].join("\n");
}

/** 閉じた件数を返す。条件が揃わない・読めない・閉じられないときは何も閉じず 0。 */
export function closeRecoveredIssues(input: CloseInput, run: GhRunner = gh): number {
  const decision = closeDecision(input);
  if (!decision.ok) {
    console.log(`issue-close-skipped ${decision.reason}`);
    return 0;
  }
  const repo = process.env.GITHUB_REPOSITORY;
  if (!repo || !process.env.GH_TOKEN) {
    console.log("issue-close-skipped no-credentials");
    return 0;
  }
  const listed = run(["issue", "list", "--repo", repo, "--label", "verify", "--state", "open", "--limit", "50", "--json", "number,title,body,labels"]);
  if (listed.status !== 0) {
    console.log("issue-close-failed");
    return 0;
  }
  let issues: ListedIssue[];
  try {
    const parsed: unknown = JSON.parse(listed.stdout);
    if (!Array.isArray(parsed)) throw new Error("not-array");
    issues = parsed as ListedIssue[];
  } catch {
    console.log("issue-close-failed");
    return 0;
  }
  const comment = closeComment(input);
  let closed = 0;
  for (const issue of issues) {
    if (!isBotResultIssue(issue, input.checkedAt)) continue;
    const result = run(["issue", "close", String(issue.number), "--repo", repo, "--reason", "completed", "--comment", comment]);
    if (result.status === 0) closed += 1;
    else console.log("issue-close-failed");
  }
  console.log(`issue-closed ${closed}`);
  return closed;
}
