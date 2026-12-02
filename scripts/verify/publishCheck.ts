/**
 * 照合結果を main に push したあと、公開された latest.json が今回の実行の結果かを確かめる。
 * 見る先は、push した commit の sha を固定した raw URL。
 * GitHub Pages は使わない（このワークフローの自動コミットでは Pages がすぐには更新されず、遅れている古い結果を読んでしまうため）。
 * 読めない・中身が違う・push していないときは閉じない（安全側）。
 */

import type { VerifyFile } from "../../client/src/lib/verifyFreshness";
import { parseVerifyFile } from "../../client/src/lib/verifyFreshness";

export const RAW_LATEST_PATH = "client/public/verify/latest.json";

const SHA_RE = /^[0-9a-f]{40}$/i;
const REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

/** sha を固定した raw URL。不正な sha やリポジトリ名なら null（URL に足さない）。 */
export function rawLatestUrl(repo: string, sha: string): string | null {
  if (!REPO_RE.test(repo) || !SHA_RE.test(sha)) return null;
  return `https://raw.githubusercontent.com/${repo}/${sha.toLowerCase()}/${RAW_LATEST_PATH}`;
}

export type PublishMatchInput = {
  /** git push が成功したか */
  pushed: boolean;
  /** push した commit の sha（40桁）。無ければ閉じない */
  sha: string | undefined;
  /** 今回の実行が書いた latest.json */
  local: VerifyFile | null;
  /** 公開 URL から読んだ latest.json（読めなければ null） */
  published: VerifyFile | null;
  /** 公開 URL への取得が HTTP 200 で、JSON としてパースできたか */
  fetchOk: boolean;
  /** 期待する項目ID。出どころは items.ts の VERIFY_ROW_IDS */
  expectedIds: readonly string[];
};

export type PublishMatchDecision = { ok: true } | { ok: false; reason: string };

function allMatchExpected(file: VerifyFile, expectedIds: readonly string[]): boolean {
  if (file.items.length !== expectedIds.length) return false;
  const expected = new Set(expectedIds);
  if (expected.size !== expectedIds.length) return false;
  const seen = new Set<string>();
  for (const item of file.items) {
    if (!expected.has(item.id) || seen.has(item.id) || item.status !== "match") return false;
    seen.add(item.id);
  }
  return seen.size === expected.size;
}

/**
 * 閉じる前の公開確認。1つでも欠けたら理由の記号を返して閉じない。
 * checkedAt が今回と一致し、公開側も手元も期待件数ですべて match、ID集合が一致すること。
 */
export function publishMatchDecision(input: PublishMatchInput): PublishMatchDecision {
  if (!input.pushed) return { ok: false, reason: "not-pushed" };
  if (!input.sha) return { ok: false, reason: "no-sha" };
  // repo 名は URL 生成時に見る。ここでは sha の形だけ見る
  if (!SHA_RE.test(input.sha)) return { ok: false, reason: "no-sha" };
  if (!input.fetchOk) return { ok: false, reason: "fetch-failed" };
  if (!input.published || !input.local) return { ok: false, reason: "unreadable" };
  if (!input.local.checkedAt || input.published.checkedAt !== input.local.checkedAt) {
    return { ok: false, reason: "checkedAt" };
  }
  if (!allMatchExpected(input.local, input.expectedIds)) return { ok: false, reason: "local" };
  if (!allMatchExpected(input.published, input.expectedIds)) return { ok: false, reason: "published" };
  return { ok: true };
}

export type FetchedJson = { ok: true; status: number; raw: unknown } | { ok: false; status: number };

export type FetchLike = (url: string, init?: { headers?: Record<string, string> }) => Promise<{
  status: number;
  text(): Promise<string>;
}>;

/** 公開 JSON を読む。認証ヘッダは付けない（秘密を送らない）。200 以外・通信失敗・JSON でないときは ok: false。 */
export async function fetchPublishedJson(url: string, fetchImpl: FetchLike): Promise<FetchedJson> {
  try {
    const res = await fetchImpl(url, { headers: { "Cache-Control": "no-cache", Accept: "application/json" } });
    if (res.status !== 200) return { ok: false, status: res.status };
    try {
      return { ok: true, status: 200, raw: JSON.parse(await res.text()) };
    } catch {
      return { ok: false, status: 200 };
    }
  } catch {
    return { ok: false, status: 0 };
  }
}

export function parsePublished(raw: unknown): VerifyFile | null {
  return parseVerifyFile(raw);
}
