#!/usr/bin/env node
/**
 * Notion「全スタッフ一覧」DB → client/src/data/recruitSummary.json（採用画面の件数だけの写し）。
 *
 * 2026-11-29 林さん「採用状況を可視化したい。店舗が増えてどの店舗が何人社員やパートがいて、
 * 何人採用予定なのか？などわからなくなってきま」。
 *
 * 公開リポジトリなので、名前・かな・日付など人を特定できる列は読まない。
 * 読む列は 店舗・希望店舗・雇用形態・採用・在籍・採用ステータス（旧列）・ダッシュボード対象 だけで、
 * その組み合わせごとの「件数」だけを書き出す。全行（ダッシュボード対象でない応募者も）を読む。
 * Notion は読むだけ（query と database の取得以外は呼ばない）。
 *
 * 使い方:
 *   NOTION_TOKEN=... node scripts/sync-recruit-summary.mjs
 *   node scripts/sync-recruit-summary.mjs --from-cells <path.json>   # 件数の組み合わせを渡す（手元確認用）
 *     { "取得日時": "...", "rowCount": 113, "options": {...}, "cells": [...] } の形（このファイルと同じ形）
 *
 * 旧列「採用ステータス」を読むのは「内定済み未契約」がこの列にしか無いため（2026-11-29 時点）。
 * 旧列を消す前に、この値を新列へ移すこと（docs/recruit-summary.md）。
 */
import { writeFileSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const DATABASE_ID = "2dfab44d3cb98031a890e8de4ed0d1ff";
const NOTION_VERSION = "2022-06-28";
const OUT = resolve(dirname(fileURLToPath(import.meta.url)), "../client/src/data/recruitSummary.json");

const cellsArg = process.argv.indexOf("--from-cells");
const cellsPath = cellsArg >= 0 ? process.argv[cellsArg + 1] : null;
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
  return { stage: opts("採用・在籍"), employment: opts("雇用形態"), store: opts("店舗") };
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
      out.push({
        store: sel("店舗"),
        hope: sel("希望店舗"),
        employment: sel("雇用形態"),
        stage: sel("採用・在籍"),
        oldStatus: sel("採用ステータス"),
        dashboardTarget: props["ダッシュボード対象"]?.checkbox === true,
      });
    }
    cursor = json.has_more ? json.next_cursor : undefined;
  } while (cursor);
  return out;
}

function toCells(rows) {
  const map = new Map();
  for (const r of rows) {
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

let snapshot;
if (cellsPath) {
  const raw = JSON.parse(readFileSync(cellsPath, "utf-8"));
  snapshot = {
    syncedAt: raw.syncedAt ?? raw["取得日時"],
    rowCount: raw.rowCount,
    options: raw.options,
    cells: raw.cells,
  };
} else {
  const [options, rows] = await Promise.all([readOptions(), readRows()]);
  snapshot = { syncedAt: new Date().toISOString(), rowCount: rows.length, options, cells: toCells(rows) };
}

const sum = snapshot.cells.reduce((a, c) => a + c.count, 0);
if (!snapshot.rowCount || sum !== snapshot.rowCount) {
  console.error(`件数が合いません（行数 ${snapshot.rowCount} / 組み合わせの合計 ${sum}）。書き出しを中止します。`);
  process.exit(1);
}
// 書き出すのは件数と選択肢だけ。名前の列は最初から読んでいない
writeFileSync(OUT, `${JSON.stringify(snapshot, null, 1)}\n`);
console.log(`採用の写し: ${snapshot.rowCount}行 / 組み合わせ ${snapshot.cells.length}`);
