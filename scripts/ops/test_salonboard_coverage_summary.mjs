import { test } from "node:test";
import assert from "node:assert/strict";
import { coverageSummary } from "./salonboard_coverage_summary.mjs";

test("partial coverage separates missing rows from missing sales and keeps exact count", () => {
  const s = coverageSummary({status:"partial_coverage", expected_date:"2030-05-07", covered_store_count:9, expected_store_count:10});
  assert.match(s, /2030-05-07/);
  assert.match(s, /9 \/ 10/);
  assert.match(s, /売上欠落・売上0円・休業のいずれも確定しません/);
});
test("source outage is not reported as missing store coverage", () => {
  const s = coverageSummary({status:"source_unavailable", covered_store_count:null, expected_store_count:10});
  assert.match(s, /取得または検査ができませんでした/);
  assert.doesNotMatch(s, /客数行のある院/);
});
test("passing coverage does not certify sales and suppresses untrusted values", () => {
  const s = coverageSummary({status:"coverage_complete", expected_date:"<bad>", covered_store_count:10, expected_store_count:10});
  assert.match(s, /10 \/ 10/);
  assert.match(s, /売上の照合とは別/);
  assert.doesNotMatch(s, /<bad>/);
});
test("no rows and no source are distinct results", () => {
  assert.match(coverageSummary({status:"missing_target_date"}), /前日分の客数行がありません/);
  assert.match(coverageSummary({status:"not_due"}), /まだ判定時刻前/);
});
