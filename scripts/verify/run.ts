/**
 * 元データを読み直し、本番画面と突き合わせ、結果JSONを書く。
 * ログに出してよいのは項目ID・状態・件数・時刻と、失敗した段階の名前だけ。
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CATALOG_IDS, catalogItems } from "./catalog";
import { loadProbe } from "./catalog/probe";
import { VerifySafeError, publicText, summarizeCounts, toPublicResult } from "./compare";
import { evaluate } from "./evaluate";
import { openIssueIfNeeded } from "./issue";
import { VERIFY_ROW_IDS } from "./items";
import { readSources } from "./notion";
import { copyAtFromText } from "./rules/view";
import { readScreen } from "./screen";

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), "../../client/public/verify/latest.json");

async function main(): Promise<void> {
  const started = Date.now();
  const checkedAt = new Date().toISOString();
  const source = await readSources();
  const screen = await readScreen();
  const copyAt = copyAtFromText(readFileSync(new URL("../../client/src/data/taskLog.ts", import.meta.url), "utf8"));
  const probe = await loadProbe();
  probe.screen = screen.metrics;
  const items = [...evaluate(source, screen, new Date(), copyAt), ...catalogItems(probe)];
  const text = publicText(toPublicResult(checkedAt, items), [...VERIFY_ROW_IDS, ...CATALOG_IDS]);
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
  console.log(`unconnected ${counts.unconnected}`);
  console.log(`elapsedMin ${((Date.now() - started) / 60000).toFixed(1)}`);
  if (counts.mismatch + counts.nodata + counts.unconnected > 0) openIssueIfNeeded("result", checkedAt, items);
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
