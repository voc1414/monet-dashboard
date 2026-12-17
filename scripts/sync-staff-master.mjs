#!/usr/bin/env node
/**
 * Notion「全スタッフ一覧」DB → client/src/data/staffMaster.ts を再生成する。
 *
 * 入力経路は2つある。どちらでも同じ staffMaster.ts が出る。
 *
 * ①インテグレーション・トークン経路（自動・CIから回せる）
 *   NOTION_TOKEN=ntn_xxx node scripts/sync-staff-master.mjs
 *   前提: 対象DBがそのインテグレーションに接続されていること。未接続だと
 *   404「Make sure the relevant pages ... are shared」が返る。
 *   2026-08-30時点、手元の2トークン（hayashin-guard / gf-crm）はどちらも未接続で404。
 *   注意: Notion の「Claudeコネクタ」(OAuth) を接続してもこの経路は通らない。
 *   別物なので、コネクタ側で接続済みでも下の②を使う。
 *
 * ②スナップショット経路（Claudeコネクタ／MCPで読めている場合。トークン不要）
 *   node scripts/sync-staff-master.mjs --from-json <path.json>
 *   JSON は Notion の列名そのままの配列。取得日を添える（鮮度が分かるように）:
 *     { "取得日": "2026-08-30",
 *       "rows": [ { "名前": "坂手 芳", "店舗": "堀江院2nd",
 *                   "サロンボード表示名": "坂手",
 *                   "かな": "さかで かおる", "採用・在籍": "入社済",
 *                   "進捗": "入社済", "退職月": null } ] }
 *   「ダッシュボード対象」の絞り込みは読み出し側で済ませておく（rows は対象者のみ）。
 *
 * 読み取る列は名前・店舗・サロンボード表示名・かな・退職月・採用・在籍・進捗・店舗の履歴・LINE ID。
 * LINE ID（monet本部LINEのLINEユーザーID）は公開リポジトリに書かないよう、SHA-256 の先頭16文字（lineIdKeys）だけ出す。
 * 写しとして出す列は従来どおり（name / store / displayName / kana / status / retiredMonth）。
 * 採用・在籍（空欄のみ進捗で補完）と進捗の退職判定が矛盾するときは前回の確定表示を維持する。
 * 履歴書・労働契約書・雇用形態は人事の正本なので取得しない。
 * ニックネームも取らない。呼び名の正本は月末報告書スプレッドシートのニックネーム列
 * （2026-10-02 林さん決定。client/src/lib/staffDisplayName.ts）。
 *
 * 「かな」列（"せい めい" 形式）は表記ゆれ照合の材料。ここから カタカナ・ローマ字ゆれを
 * 機械生成するので、別名を手で並べる表はもう増やさない（client/src/lib/stylistAlias.ts）。
 * 空のままでもクラッシュはしないが、その人はローマ字・かな表記で当たらなくなる。
 */
import { writeFileSync, readFileSync, existsSync } from "node:fs";
import { indexPublishedStaff, publishedStaffFromMirror, resolveStaffEmployment, staffIdentityKey } from "./lib/staffEmployment.mjs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { lineIdKeysOf } from "./lib/lineIdKey.mjs";

const DATABASE_ID = "2dfab44d3cb98031a890e8de4ed0d1ff";
const NOTION_VERSION = "2022-06-28";
const OUT = resolve(dirname(fileURLToPath(import.meta.url)), "../client/src/data/staffMaster.ts");

const jsonArgIndex = process.argv.indexOf("--from-json");
const jsonPath = jsonArgIndex >= 0 ? process.argv[jsonArgIndex + 1] : null;
const outArgIndex = process.argv.indexOf("--out");
const outPath = outArgIndex >= 0 ? process.argv[outArgIndex + 1] : null;
const dryRun = process.argv.includes("--dry-run");
const token = process.env.NOTION_TOKEN;

if (jsonArgIndex >= 0 && !jsonPath) {
  console.error("--from-json の後にJSONのパスを渡してください。");
  process.exit(1);
}
if (outArgIndex >= 0 && !outPath) {
  console.error("--out の後に書き出し先のパスを渡してください。");
  process.exit(1);
}
if (!jsonPath && !token) {
  console.error("入力がありません。次のどちらかで実行してください:");
  console.error("  ① NOTION_TOKEN=... node scripts/sync-staff-master.mjs");
  console.error("  ② node scripts/sync-staff-master.mjs --from-json <path.json>");
  console.error("  任意: --out <path> で書き出し先を変える / --dry-run で書き出さない");
  process.exit(1);
}

const plain = (prop) =>
  (prop?.rich_text ?? prop?.title ?? []).map((t) => t.plain_text).join("").trim();

async function fetchAll() {
  const out = [];
  let cursor;
  do {
    const res = await fetch(`https://api.notion.com/v1/databases/${DATABASE_ID}/query`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Notion-Version": NOTION_VERSION,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        page_size: 100,
        start_cursor: cursor,
        filter: { property: "ダッシュボード対象", checkbox: { equals: true } },
      }),
    });
    if (!res.ok) {
      throw new Error(`Notion API ${res.status}: ${(await res.json()).message ?? ""}`);
    }
    const json = await res.json();
    out.push(...json.results);
    cursor = json.has_more ? json.next_cursor : undefined;
  } while (cursor);
  return out;
}

/**
 * 入力を「Notionの列名そのままのオブジェクト」の配列に揃える。
 * ①API経路は properties を剥がし、②JSON経路はそのまま使う。
 */
async function readRows() {
  if (jsonPath) {
    const raw = JSON.parse(readFileSync(jsonPath, "utf-8"));
    const rows = Array.isArray(raw) ? raw : raw.rows;
    if (!Array.isArray(rows)) {
      console.error(`${jsonPath} の形式が違います。配列か { "rows": [...] } を渡してください。`);
      process.exit(1);
    }
    const asOf = Array.isArray(raw) ? null : raw["取得日"];
    console.log(
      `入力: ${jsonPath}（${rows.length}行${asOf ? ` / 取得日 ${asOf}` : " / 取得日なし"}）`
    );
    if (!asOf) {
      console.warn('⚠ 「取得日」が無いスナップショットです。いつのNotionか分からないので添えてください。');
    }
    return rows;
  }
  return (await fetchAll()).map((p) => {
    const props = p.properties;
    return {
      名前: plain(props["名前"]),
      店舗: props["店舗"]?.select?.name ?? "",
      サロンボード表示名: plain(props["サロンボード表示名"]),
      かな: plain(props["かな"]),
      採用・在籍: props["採用・在籍"]?.select?.name ?? "",
      進捗: props["進捗"]?.select?.name ?? "",
      退職月: plain(props["退職月"]) || null,
      店舗の履歴: plain(props["店舗の履歴"]),
      "LINE ID": plain(props["LINE ID"]),
    };
  });
}

const rows = await readRows();
const dest = outPath || OUT;
const previous = indexPublishedStaff(existsSync(dest) ? publishedStaffFromMirror(readFileSync(dest, "utf8")) : []);
let conflicts = 0;


const staff = rows
  .map((r) => {
    const name = (r["名前"] ?? "").trim();
    const store = (r["店舗"] ?? "").trim();
    const displayName = (r["サロンボード表示名"] ?? "").trim() || name;
    // 表記ゆれ照合の材料。"せい めい"（半角スペース区切り）。全角スペースも受ける
    const kana = (r["かな"] ?? "").replace(/[\s　]+/g, " ").trim();
    const { status, retiredMonth, conflict } = resolveStaffEmployment(
      r["採用・在籍"], r["進捗"], r["退職月"], previous.get(staffIdentityKey(name, store)),
    );
    if (conflict) conflicts++;
    if (!name || !status) return null;
    // 店舗を移った人だけ。例「土橋院 〜2026-11 / 本通り院 2026-12〜」（空なら書き出さない）
    const storeHistory = (r["店舗の履歴"] ?? "").replace(/[\s　]+/g, " ").trim();
    // LINE ID は照合キー（ハッシュ）にしてから写す。IDそのものは書き出さない
    const lineIdKeys = lineIdKeysOf(r["LINE ID"]);
    return { name, store, displayName, kana, status, retiredMonth, storeHistory, lineIdKeys };
  })
  .filter(Boolean)
  .sort((a, b) => a.store.localeCompare(b.store, "ja") || a.name.localeCompare(b.name, "ja"));

if (conflicts) console.warn(`::warning::退職状態が矛盾する人事台帳 ${conflicts}件。確認できるまで判定を更新しません。`);
// 退職月が不明でも現役から外す。月別の過去実績は保持する。
const missing = staff.filter((s) => s.status === "retired" && !s.retiredMonth);
if (missing.length) {
  console.warn(`::warning::退職月が空欄または形式外 ${missing.length}件。月別の除外判定は保留します。`);

}
// 書き方の検知: 店舗の履歴は「店舗 開始月〜終了月」を「/」でつなぐ。読めない行は警告だけ（写しには書き出す。照合が不一致で知らせる）
const HISTORY_PART = /^\S+ (\d{4}-\d{2}(?:-\d{2})?)? ?[〜~] ?(\d{4}-\d{2}(?:-\d{2})?)?$/;
const badHistory = staff.filter(
  (s) => s.storeHistory && !s.storeHistory.split(/ ?[/／] ?/).every((part) => HISTORY_PART.test(part.trim()) && /\d/.test(part))
);
if (badHistory.length) {
  console.warn(`⚠ 店舗の履歴が読めない ${badHistory.length}名: ${badHistory.map((s) => s.name).join(", ")}`);
  console.warn('  → 例「土橋院 〜2026-11 / 本通り院 2026-12〜」の形で書いてください（月の途中なら「〜2026-12-11 / 本通り院 2026-12-12〜」）。');
}
// 取りこぼしの検知: かなが無い人は、ローマ字・かな表記の担当者名で当たらなくなる
const noKana = staff.filter((s) => !/^[ぁ-んー]+ [ぁ-んー]+$/.test(s.kana));
if (noKana.length) {
  console.warn(`⚠ かなが未入力／形式外 ${noKana.length}名: ${noKana.map((s) => `${s.name}(${s.kana || "空"})`).join(", ")}`);
  console.warn('  → Notion「かな」に ひらがなで "せい めい"（半角スペース区切り）を入れてください。');
  console.warn("    空のままだと、その人はローマ字・かな表記のアンケート回答に紐づきません。");
}
if (!staff.length) {
  console.error("0件でした。書き出しを中止します（誤って全員を消さないため）。");
  process.exit(1);
}

const j = (v) => JSON.stringify(v);
const body = `/**
 * スタッフマスタ — Notion「全スタッフ一覧」DB の写し（自動生成ファイル・手で編集しない）
 *
 * 正本: https://app.notion.com/p/2dfab44d3cb98031a890e8de4ed0d1ff
 *       （data source: collection://2dfab44d-3cb9-8077-8b43-000bfbfa4de8）
 * 生成: npm run sync:staff  （scripts/sync-staff-master.mjs）
 * 対象: Notion 側で「ダッシュボード対象」にチェックのある行＝進捗が 入社済 / 退職 の人。
 *
 * 退社・在籍を直すときは **Notion を編集** してから再生成すること。
 * ここを手で書き換えても次の同期で上書きされる。
 *
 * 注意: displayName（サロンボード表示名）はローマ字が多く、Akiko / Mika / Yu / Nao /
 * Mayu / Minaho / Yukiko が複数店舗に重複する。照合は必ず store とセットで行う。
 *
 * 呼び名（ニックネーム）はここに持たない。正本は月末報告書スプレッドシートのニックネーム列
 * （2026-10-02 林さん決定。lib/staffDisplayName.ts 参照）。
 *
 * kana（"せい めい"）は表記ゆれ照合の材料。カタカナ・ローマ字のゆれは lib/stylistAlias.ts が
 * ここから機械生成する。別名を手で並べた表は増やさない（読みを直すなら Notion の「かな」）。
 */

export type StaffMasterEntry = {
  /** Notion の氏名（人事上の正式名） */
  name: string;
  /** 所属店舗（正規化後の呼称。例: 堀江院2nd） */
  store: string;
  /** サロンボード・月末報告書に出る表示名 */
  displayName: string;
  /**
   * 氏名の読み。"せい めい"（ひらがな・半角スペース区切り）。Notion「かな」列が正本。
   * 表記ゆれ照合の材料で、未入力なら空文字（照合はできるが かな・ローマ字では当たらない）
   */
  kana: string;
  status: "active" | "retired";
  /** "YYYY-MM"。この月以降のデータを除外する。在籍者は null */
  retiredMonth: string | null;
  /** 店舗を移った人だけ。Notion「店舗の履歴」（例「土橋院 〜2026-11 / 本通り院 2026-12〜」） */
  storeHistory?: string;
  /**
   * Notion「LINE ID」（monet本部LINEの本人のLINEユーザーID）の照合キー。公開リポジトリなのでIDそのものは書かず、
   * SHA-256 の先頭16文字だけを持つ（lib/lineIdKey.ts）。月末報告書の名前が月ごとに違っても同じ人にするために使う。
   */
  lineIdKeys?: string[];
};

export const STAFF_STATUS_REVIEW_COUNT = ${conflicts};

export const STAFF_MASTER: StaffMasterEntry[] = [
${staff
  .map(
    (s) =>
      `  { name: ${j(s.name)}, store: ${j(s.store)}, displayName: ${j(
        s.displayName
      )}, kana: ${j(
        s.kana
      )}, status: ${j(s.status)}, retiredMonth: ${
        s.retiredMonth ? j(s.retiredMonth) : "null"
      }${s.storeHistory ? `, storeHistory: ${j(s.storeHistory)}` : ""}${
        s.lineIdKeys.length ? `, lineIdKeys: [${s.lineIdKeys.map(j).join(", ")}]` : ""
      } },`
  )
  .join("\n")}
];

/** 退社者のみ（退社月が入っているもの） */
export const RETIRED_FROM_MASTER = STAFF_MASTER.filter(
  (s): s is StaffMasterEntry & { retiredMonth: string } =>
    s.status === "retired" && !!s.retiredMonth
);
`;

const summary = `${staff.length}名（在籍 ${
  staff.filter((s) => s.status === "active").length
} / 退社 ${staff.filter((s) => s.status === "retired").length}）`;
if (dryRun) {
  console.log(`dry-run: 書き出しなし ${summary}`);
} else {
  writeFileSync(dest, body, "utf-8");
  console.log(
    dest === OUT ? `staffMaster.ts を更新: ${summary}` : `書き出し: ${dest} ${summary}`
  );
}
