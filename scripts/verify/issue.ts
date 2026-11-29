/**
 * 不一致・データなし・ジョブ失敗のとき、同じ内容の Issue が開いていなければ作る。
 * 本文は項目ID・状態・時刻だけ。時刻が違うだけの再実行は重複にしない。
 */

import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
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

function gh(args: string[]): { status: number; stdout: string } {
  const result = spawnSync("gh", args, { encoding: "utf8" });
  return { status: result.status ?? 1, stdout: result.stdout ?? "" };
}

export function openIssueIfNeeded(kind: "result" | "job", checkedAt: string, items: ItemResult[]): void {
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
  const listed = gh(["issue", "list", "--repo", repo, "--label", "verify", "--state", "open", "--limit", "50", "--json", "body"]);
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
  gh(["label", "create", "verify", "--repo", repo, "--color", "B60205", "--description", "照合", "--force"]);
  const dir = mkdtempSync(join(tmpdir(), "verify-issue-"));
  try {
    const file = join(dir, "body.txt");
    writeFileSync(file, body, { mode: 0o600 });
    const created = gh(["issue", "create", "--repo", repo, "--title", issueTitle(kind), "--label", "verify", "--body-file", file]);
    console.log(created.status === 0 ? "issue-created" : "issue-create-failed");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
