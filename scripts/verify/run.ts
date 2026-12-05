/**
 * 元データを読み直し、本番画面と突き合わせ、結果JSONを書く。
 * ログに出してよいのは項目ID・状態・件数・時刻と、失敗した段階の名前だけ。
 * ずれIssueを閉じるのは、結果を main に push したあとの closeRecovered.ts（verify.yml）で行う。
 */
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { VerifySafeError, publicText, summarizeCounts, toPublicResult } from "./compare";
import { evaluate } from "./evaluate";
import { openIssueIfNeeded } from "./issue";
import { readRoster, readSources } from "./notion";
import { evaluateNps, npsPeriods, readNpsSource } from "./nps";
import { readNpsScreen } from "./npsScreen";
import { readScreen } from "./screen";

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), "../../client/public/verify/latest.json");

async function main(): Promise<void> {
  const started = Date.now();
  const checkedAt = new Date().toISOString();
  const source: Parameters<typeof evaluate>[0] = await readSources();
  const screen = await readScreen();
  const npsSource = await readNpsSource(await readRoster());
  source.nps = npsSource;
  screen.nps = npsSource ? await readNpsScreen(npsPeriods(npsSource.answers, npsSource.reports), npsPeriods(npsSource.answers)) : null;
  // Print only aggregate causes, never names, scores, dates of responses, or row contents.
  const npsCauses = new Map<string, number>();
  for (const problem of evaluateNps(npsSource, screen.nps ?? null).problems) {
    const key = `${problem.id} ${problem.check}`;
    npsCauses.set(key, (npsCauses.get(key) ?? 0) + 1);
  }
  for (const [key, count] of npsCauses) console.log(`nps-check-count ${key} ${count}`);
  const items = evaluate(source, screen, new Date());
  const text = publicText(toPublicResult(checkedAt, items));
  if (!text) {
    console.log("result-rejected");
    openIssueIfNeeded("job", checkedAt, []);
    process.exit(1);
  }
  writeFileSync(OUT, text);
  const counts = summarizeCounts(items);
  console.log(`checkedAt ${checkedAt}`);
  for (const item of items) console.log(`${item.id} ${item.status}`);
  console.log(`match ${counts.match}`);
  console.log(`mismatch ${counts.mismatch}`);
  console.log(`nodata ${counts.nodata}`);
  console.log(`elapsedMin ${((Date.now() - started) / 60000).toFixed(1)}`);
  if (counts.mismatch + counts.nodata > 0) openIssueIfNeeded("result", checkedAt, items);
}

main().catch((error: unknown) => {
  console.log(error instanceof VerifySafeError ? error.message : "verify job fail");
  try {
    openIssueIfNeeded("job", new Date().toISOString(), []);
  } catch {
    console.log("issue-create-failed");
  }
  process.exit(1);
});
