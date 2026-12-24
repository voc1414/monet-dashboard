/**
 * 客数の行がない院が「会計0件の日」なのか「取り漏れ」なのかを、別々に取った2つの月合計で見分ける。
 *
 * daily_new は会計が1件もない日は行を作らない（salonboard-scraper/aggregate_daily_new.js）。
 * そのため行がないだけでは、会計0件とも取り漏れとも言えない。
 *   sales_summary  … 売上明細CSV（daily_new と同じ元データ）を足した店舗×月の純売上
 *   store_official … サロンボードの「月別売上集計」を院ごとに開いて読んだ純売上（別に取ったもの）
 * その日の会計が明細から落ちていれば、明細の合計だけが公式より小さくなる。
 * 1円まで同じなら、明細に落ちた会計はない＝その日は会計0件だった、と判断する。
 *
 * 客数では比べない。公式と明細で数え方が違い、欠けがない月でも数件ずれる。
 * 曜日の傾向・予約の空き・過去の欠けから「休みだろう」とは判断しない。
 * 分かるのは「会計が0件だった」ことまでで、休業だったかどうかは分からない。
 */
import { foldStoreName } from "../../client/src/lib/foldStoreName.ts";

/** 引用符の中のカンマ・改行に対応した CSV の読み取り */
export function parseCsv(text) {
  const rows = [];
  let row = [], cur = "", quoted = false;
  const src = (text || "").replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch !== '"') cur += ch;
      else if (src[i + 1] === '"') { cur += '"'; i++; }
      else quoted = false;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cur.trim()); cur = ""; }
    else if (ch === "\n") { row.push(cur.trim()); rows.push(row); row = []; cur = ""; }
    else if (ch !== "\r") cur += ch;
  }
  if (cur || row.length) { row.push(cur.trim()); rows.push(row); }
  return rows.filter((r) => r.some((c) => c !== ""));
}

/** 見出しで列を引く。必要な見出しが1つずつそろっていなければ null */
function table(text, columns) {
  const [header, ...rows] = parseCsv(text);
  if (!header) return null;
  const at = columns.map((c) => header.indexOf(c));
  if (at.some((i, n) => i < 0 || header.lastIndexOf(columns[n]) !== i)) return null;
  return rows.map((r) => at.map((i) => r[i] ?? ""));
}

const isoDate = (s) => {
  const m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(s);
  return m ? `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` : null;
};
const isoMonth = (s) => {
  const m = /^(\d{4})[-/](\d{1,2})(?:[-/]\d{1,2})?$/.exec(s);
  return m ? `${m[1]}-${m[2].padStart(2, "0")}` : null;
};
const yen = (s) => {
  const t = s.replace(/[,¥￥\s]/g, "");
  return /^-?\d+$/.test(t) ? Number(t) : null;
};

/** 客数表に出てくる店名 → 店舗マスタの店名。新店でも手で書き足さずに済むようマスタから決める */
export function storeAliases(dailyCsv, stores) {
  const out = {};
  for (const [raw] of table(dailyCsv, ["店舗", "日付"]) ?? []) {
    const name = foldStoreName(raw, stores);
    if (name && name !== raw) out[raw] = name;
  }
  return out;
}

/** その日の行がない院 */
export function missingStores(dailyCsv, aliases, roster, day) {
  const rows = table(dailyCsv, ["店舗", "日付"]);
  if (!rows) return [];
  const found = new Set(rows.filter(([, d]) => isoDate(d) === day).map(([s]) => aliases[s] ?? s));
  return roster.filter((s) => !found.has(s));
}

/** 店舗マスタの店名 → その月の純売上。読めない額や、同じ院が2行ある月は null（比べない） */
function monthlySales(csv, stores, month) {
  const rows = table(csv, ["店舗", "年月", "純売上"]);
  if (!rows) return null;
  const out = new Map();
  for (const [raw, ym, amount] of rows) {
    if (isoMonth(ym) !== month) continue;
    const name = foldStoreName(raw, stores);
    if (name) out.set(name, out.has(name) ? null : yen(amount));
  }
  return out;
}

/**
 * 行がない院ごとの判定。
 *   no_sales      … 月の純売上が2つの集計で同じ＝その日は会計0件
 *   sales_differ  … 月の純売上が違う＝取り漏れの疑い
 *   unverified    … 比べる材料がそろわない
 */
export function judgeMissing({ missing, rosterSize, day, summaryCsv, officialCsv, stores }) {
  const unverified = (reason) => missing.map((store) => ({ store, verdict: "unverified", reason }));
  if (missing.length === 0) return [];
  // 前日の行がどの院にもないときは、取得そのものが止まった疑い。会計0件とは扱わない
  if (missing.length >= rosterSize) return unverified("no_store_reported");
  const month = day.slice(0, 7);
  const detail = summaryCsv ? monthlySales(summaryCsv, stores, month) : null;
  const official = officialCsv ? monthlySales(officialCsv, stores, month) : null;
  if (!detail || !official || detail.size === 0) return unverified("totals_unavailable");
  return missing.map((store) => {
    const o = official.get(store);
    // 月に会計が1件もない院は明細の集計に行ができない＝0円。公式のほうは0円でも行がある
    const d = detail.has(store) ? detail.get(store) : 0;
    if (o === undefined || o === null || d === null) return { store, verdict: "unverified", reason: "totals_unavailable" };
    return { store, verdict: o === d ? "no_sales" : "sales_differ" };
  });
}
