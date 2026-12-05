#!/usr/bin/env node
/**
 * Notion「全スタッフ一覧」DB → client/src/data/recruitSummary.json（採用画面の件数だけの写し）。
 *
 * 2026-11-29 林さん「採用状況を可視化したい。店舗が増えてどの店舗が何人社員やパートがいて、
 * 何人採用予定なのか？などわからなくなってきま」。
 *
 * 読む列は 店舗・希望店舗・雇用形態・採用・在籍・採用ステータス（旧列）・ダッシュボード対象 で、
 * その組み合わせごとの「件数」を書き出す。全行（ダッシュボード対象でない応募者も）を読む。
 * 「事前ヒアリング日時」は確認待ち件数（②）のためにだけ読む。写しには件数 reviewPending だけ書く
 * （日付・ページID・名前は書かない）。申込日だけの人（①）は数えない。
 *
 * Publishes aggregate data only. Individual names are not used in this job.
 * Notion は読むだけ（query と database の取得以外は呼ばない）。
 *
 * 使い方:
 *   NOTION_TOKEN=... node scripts/sync-recruit-summary.mjs
 *   node scripts/sync-recruit-summary.mjs --from-cells <path.json>   # 件数の組み合わせを渡す（手元確認用）
 *     { "取得日時": "...", "rowCount": 113, "options": {...}, "cells": [...] } の形（このファイルと同じ形）
 *   --check-only を付けると、件数のチェックだけして書き出さない
 *
 * 旧列「採用ステータス」を読むのは「内定済み未契約」がこの列にしか無いため（2026-11-29 時点）。
 * 旧列を消す前に、この値を新列へ移すこと（docs/recruit-summary.md）。
 */
import { writeFileSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { publicRecruitSnapshot } from "./public-recruit-snapshot.mjs";

const DATABASE_ID = "2dfab44d3cb98031a890e8de4ed0d1ff";
const NOTION_VERSION = "2022-06-28";
const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(HERE, "../client/src/data/recruitSummary.json");


// GAS の自然辞退②と同じ判定（scripts/lib/hearingReviewPending.ts と揃えること）
const WAIT_STAGES = new Set(["事前ヒアリング待ち", "事前ヒアリング済み"]);
function tokyoYmd(d = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}
function notionDateToTokyoYmd(raw) {
  const t = String(raw ?? "").trim();
  if (!t) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const d = new Date(t);
  if (Number.isNaN(d.getTime())) return null;
  return tokyoYmd(d);
}
function addCalendarMonthsYmd(ymd, months) {
  const p = String(ymd).split("-");
  let y = +p[0], m = +p[1], day = +p[2];
  m += months;
  while (m > 12) { y += 1; m -= 12; }
  while (m < 1) { y -= 1; m += 12; }
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  if (day > last) day = last;
  return `${y}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
function isHearingReviewPending(stage, hearingAt, today) {
  if (!WAIT_STAGES.has(stage)) return false;
  const start = notionDateToTokyoYmd(hearingAt);
  if (!start) return false;
  return today >= addCalendarMonthsYmd(start, 2);
}

const cellsArg = process.argv.indexOf("--from-cells");
const cellsPath = cellsArg >= 0 ? process.argv[cellsArg + 1] : null;
// --check-only: チェックだけして書き出さない（テスト用）
const checkOnly = process.argv.includes("--check-only");
const token = process.env.NOTION_TOKEN;

if (!cellsPath && !token) {
  console.error("NOTION_TOKEN か --from-cells <path.json> を渡してください。");
  process.exit(1);
}

const headers = () => ({
  Authorization: `Bearer ${token}`,
  "Notion-Version": NOTION_VERSION,
  "Content-Type": "application/json",
});

async function readOptions() {
  const res = await fetch(`https://api.notion.com/v1/databases/${DATABASE_ID}`, { headers: headers() });
  if (!res.ok) throw new Error(`Notion API ${res.status}（スキーマ）`);
  const props = (await res.json()).properties ?? {};
  const opts = (name) => (props[name]?.select?.options ?? []).map((o) => o.name);
  return { stage: opts("採用・在籍"), employment: opts("雇用形態"), store: opts("店舗"), hope: opts("希望店舗"), oldStatus: opts("採用ステータス") };
}

async function readRows() {
  const out = [];
  let cursor;
  do {
    const res = await fetch(`https://api.notion.com/v1/databases/${DATABASE_ID}/query`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        page_size: 100,
        start_cursor: cursor,
      }),
    });
    if (!res.ok) throw new Error(`Notion API ${res.status}（行）`);
    const json = await res.json();
    for (const p of json.results) {
      const props = p.properties ?? {};
      const sel = (name) => (props[name]?.select?.name ?? "").trim();
      const stage = sel("採用・在籍");
      const hearingAt = props["事前ヒアリング日時"]?.date?.start ?? "";
      const row = {
        store: sel("店舗"),
        hope: sel("希望店舗"),
        employment: sel("雇用形態"),
        stage,
        oldStatus: sel("採用ステータス"),
        dashboardTarget: props["ダッシュボード対象"]?.checkbox === true,
        hearingAt,
      };
      out.push(row);
    }
    cursor = json.has_more ? json.next_cursor : undefined;
  } while (cursor);
  return out;
}

function toCells(rows) {
  const map = new Map();
  for (const { hearingAt: _hearingAt, ...r } of rows) {
    const key = JSON.stringify([r.store, r.hope, r.employment, r.stage, r.oldStatus, r.dashboardTarget]);
    const cur = map.get(key);
    if (cur) cur.count += 1;
    else map.set(key, { ...r, count: 1 });
  }
  return [...map.values()].sort((a, b) =>
    JSON.stringify([a.stage, a.store, a.hope, a.employment, a.oldStatus, a.dashboardTarget]).localeCompare(
      JSON.stringify([b.stage, b.store, b.hope, b.employment, b.oldStatus, b.dashboardTarget]),
    ),
  );
}

let snapshot, taxonomy;
if (cellsPath) {
  const raw = JSON.parse(readFileSync(cellsPath, "utf-8"));
  taxonomy = raw.fixtureTaxonomy;
  snapshot = {
    syncedAt: raw.syncedAt ?? raw["取得日時"],
    rowCount: raw.rowCount,
    options: raw.options,
    cells: raw.cells,
    reviewPending: raw.reviewPending ?? 0,
  };
} else {
  const [options, rows] = await Promise.all([readOptions(), readRows()]);
  taxonomy = options;
  const today = tokyoYmd();
  const reviewPending = rows.filter((r) => isHearingReviewPending(r.stage, r.hearingAt, today)).length;
  snapshot = { syncedAt: new Date().toISOString(), rowCount: rows.length, options, cells: toCells(rows), reviewPending };
}

const sum = snapshot.cells.reduce((a, c) => a + c.count, 0);
if (!snapshot.rowCount || sum !== snapshot.rowCount) {
  console.error(`件数が合いません（行数 ${snapshot.rowCount} / 組み合わせの合計 ${sum}）。書き出しを中止します。`);
  process.exit(1);
}
let publicSnapshot;
try {
  publicSnapshot = publicRecruitSnapshot(snapshot, taxonomy);
} catch {
  console.error("採用集計の形式または設定が不正です。前回の公開用集計を保持します。");
  process.exit(1);
}
if (checkOnly) {
  console.log(`採用集計チェックのみ: ${publicSnapshot.rowCount}行 / 確認待ち ${publicSnapshot.reviewPending ?? 0}人`);
  process.exit(0);
}
writeFileSync(OUT, `${JSON.stringify(publicSnapshot, null, 1)}\n`);
console.log(`採用集計: ${publicSnapshot.rowCount}行 / 確認待ち ${publicSnapshot.reviewPending ?? 0}人`);
