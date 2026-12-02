/**
 * latest.json を main に push したあとだけ動かす。
 * push した commit の sha を固定した raw を読み直し、今回の実行の結果（checkedAt・全項目 match・ID集合）と一致したときだけ、
 * ボットが作ったずれ Issue を閉じる。
 * 環境変数: VERIFY_PUSHED=1, VERIFY_PUBLISH_SHA, GITHUB_REPOSITORY, GH_TOKEN, VERIFY_ISSUE=1, GITHUB_ACTIONS, GITHUB_RUN_ID
 */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseVerifyFile } from "../../client/src/lib/verifyFreshness";
import type { ItemResult } from "./compare";
import { closeRecoveredIssues, type GhRunner } from "./issue";
import { VERIFY_ROW_IDS } from "./items";
import {
  fetchPublishedJson,
  parsePublished,
  publishMatchDecision,
  rawLatestUrl,
  type FetchLike,
} from "./publishCheck";

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), "../../client/public/verify/latest.json");

export type CloseAfterPublishInput = {
  production: boolean;
  runId: string | undefined;
  now: Date;
  pushed: boolean;
  sha: string | undefined;
  repo: string | undefined;
  localPath?: string;
  fetchImpl: FetchLike;
  gh?: GhRunner;
};

function readLocal(path: string) {
  try {
    return parseVerifyFile(JSON.parse(readFileSync(path, "utf8")));
  } catch {
    return null;
  }
}

function asItems(file: NonNullable<ReturnType<typeof parseVerifyFile>>): ItemResult[] {
  return file.items.map((item) => ({ id: item.id, status: item.status }));
}

/** 公開確認を経てから closeRecoveredIssues を呼ぶ。条件が揃わなければ閉じず 0。 */
export async function closeAfterPublish(input: CloseAfterPublishInput): Promise<number> {
  const local = readLocal(input.localPath ?? OUT);
  const url = input.repo && input.sha ? rawLatestUrl(input.repo, input.sha) : null;
  let fetchOk = false;
  let published = null;
  if (url) {
    const got = await fetchPublishedJson(url, input.fetchImpl);
    fetchOk = got.ok;
    published = got.ok ? parsePublished(got.raw) : null;
  } else {
    // sha や repo が不正なら取得しない（誤った URL にアクセスしない）
    fetchOk = false;
  }
  const match = publishMatchDecision({
    pushed: input.pushed,
    sha: input.sha,
    local,
    published,
    fetchOk,
    expectedIds: VERIFY_ROW_IDS,
  });
  if (!match.ok) {
    console.log(`issue-close-skipped ${match.reason}`);
    return 0;
  }
  if (!published?.checkedAt) {
    console.log("issue-close-skipped unreadable");
    return 0;
  }
  try {
    return closeRecoveredIssues(
      {
        production: input.production,
        runId: input.runId,
        checkedAt: published.checkedAt,
        now: input.now,
        items: asItems(published),
        expectedIds: VERIFY_ROW_IDS,
        unreadable: false,
      },
      input.gh,
    );
  } catch {
    console.log("issue-close-failed");
    return 0;
  }
}

async function main(): Promise<void> {
  const repo = process.env.GITHUB_REPOSITORY;
  const count = await closeAfterPublish({
    production: process.env.VERIFY_ISSUE === "1" && process.env.GITHUB_ACTIONS === "true",
    runId: process.env.GITHUB_RUN_ID,
    now: new Date(),
    pushed: process.env.VERIFY_PUSHED === "1",
    sha: process.env.VERIFY_PUBLISH_SHA,
    repo,
    fetchImpl: globalThis.fetch,
  });
  console.log(`issue-close-done ${count}`);
}

const here = fileURLToPath(import.meta.url);
if (process.argv[1] && resolve(process.argv[1]) === here) {
  main().catch(() => {
    console.log("issue-close-failed");
    process.exitCode = 0; // 閉じられなくても照合ジョブ自体は成功のまま
  });
}
