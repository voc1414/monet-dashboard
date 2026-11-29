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
 * 名前（2026-11-29 林さん「ダッシュボードの店舗トグルで固有名詞まで出して欲しい」）:
 *   client/src/data/recruitNameStages.json の stages にある「採用・在籍」の人だけ、
 *   名前・店舗・希望店舗・雇用形態・採用・在籍を people に書く（今は 入社済 だけ）。
 *   応募者（採用予定・選考中・内定未契約）の名前は公開リポジトリに写さない。かなは読まない。
 *   日付は確認待ち件数のために「事前ヒアリング日時」だけ読む（写しには出さない）。
 *   people の人数が件数の合計（同じ採用・在籍の値）と合わないときは書き出さずに止める。
 * Notion は読むだけ（query と database の取得以外は呼ばない）。
 *
 * 使い方:
 *   NOTION_TOKEN=... node scripts/sync-recruit-summary.mjs
 *   node scripts/sync-recruit-summary.mjs --from-cells <path.json>   # 件数の組み合わせを渡す（手元確認用）
 *     { "取得日時": "...", "rowCount": 113, "options": {...}, "cells": [...], "people": [...] } の形（このファイルと同じ形）
 *   --check-only を付けると、件数・名前のチェックだけして書き出さない
 *
 * 旧列「採用ステータス」を読むのは「内定済み未契約」がこの列にしか無いため（2026-11-29 時点）。
 * 旧列を消す前に、この値を新列へ移すこと（docs/recruit-summary.md）。
 */
import { writeFileSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const DATABASE_ID = "2dfab44d3cb98031a890e8de4ed0d1ff";
const NOTION_VERSION = "2022-06-28";
const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(HERE, "../client/src/data/recruitSummary.json");
const NAME_STAGES = new Set(
  JSON.parse(readFileSync(resolve(HERE, "../client/src/data/recruitNameStages.json"), "utf-8")).stages ?? [],
);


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
      // 名前は NAME_STAGES の人だけ読む（それ以外の行では名前の列に触れない）
      if (NAME_STAGES.has(stage)) {
        row.name = (props["名前"]?.title ?? []).map((t) => t.plain_text ?? "").join("").trim();
      }
      out.push(row);
    }
    cursor = json.has_more ? json.next_cursor : undefined;
  } while (cursor);
  return out;
}

function toPeople(rows) {
  return rows
    .filter((r) => NAME_STAGES.has(r.stage))
    .map((r) => ({ name: r.name ?? "", store: r.store, hope: r.hope, employment: r.employment, stage: r.stage }))
    .sort((a, b) => JSON.stringify([a.store, a.hope, a.stage, a.employment, a.name]).localeCompare(
      JSON.stringify([b.store, b.hope, b.stage, b.employment, b.name]),
    ));
}

function toCells(rows) {
  const map = new Map();
  for (const { name: _name, hearingAt: _hearingAt, ...r } of rows) {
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
    people: raw.people ?? [],
    reviewPending: raw.reviewPending ?? 0,
  };
} else {
  const [options, rows] = await Promise.all([readOptions(), readRows()]);
  const today = tokyoYmd();
  const reviewPending = rows.filter((r) => isHearingReviewPending(r.stage, r.hearingAt, today)).length;
  snapshot = { syncedAt: new Date().toISOString(), rowCount: rows.length, options, cells: toCells(rows), people: toPeople(rows), reviewPending };
}

const sum = snapshot.cells.reduce((a, c) => a + c.count, 0);
if (!snapshot.rowCount || sum !== snapshot.rowCount) {
  console.error(`件数が合いません（行数 ${snapshot.rowCount} / 組み合わせの合計 ${sum}）。書き出しを中止します。`);
  process.exit(1);
}
// 名前を写すのは NAME_STAGES の人だけ。人数が件数と合わない・NAME_STAGES 以外の人が混ざる・名前が空なら止める
const namedCells = snapshot.cells.filter((c) => NAME_STAGES.has(c.stage)).reduce((a, c) => a + c.count, 0);
const people = snapshot.people ?? [];
const outside = people.filter((p) => !NAME_STAGES.has(p.stage)).length;
const blank = people.filter((p) => !p.name).length;
if (people.length !== namedCells || outside > 0 || blank > 0) {
  console.error(`名前の人数が合いません（名前 ${people.length} / 件数 ${namedCells} / 対象外 ${outside} / 名前が空 ${blank}）。書き出しを中止します。`);
  process.exit(1);
}
if (checkOnly) {
  console.log(`チェックのみ: ${snapshot.rowCount}行 / 名前 ${people.length}人 / 確認待ち ${snapshot.reviewPending ?? 0}人`);
  process.exit(0);
}
writeFileSync(OUT, `${JSON.stringify(snapshot, null, 1)}\n`);
console.log(`採用の写し: ${snapshot.rowCount}行 / 組み合わせ ${snapshot.cells.length} / 名前 ${people.length}人 / 確認待ち ${snapshot.reviewPending ?? 0}人`);
