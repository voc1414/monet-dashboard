/**
 * Meta の広告アカウント照合と、トークン期限。
 * 画面の計算（client/src）は import しない。シートの店舗欄と Graph API の広告セット名を、このファイルの規則だけで比べる。
 * ログに出してよいのは項目ID・状態・件数・失敗した段階だけ。店名・広告名・金額・トークンは出さない。
 */

export const META_ACCOUNT_ID = "1546811782844907";
const SHEET_ID = "1z5JU-Onf6wiqydFUeYYoQ0czXByyZbqH4JODWkYh6Ts";
/** 2027-01-28 14:06 JST */
export const META_TOKEN_EXPIRES_AT_MS = Date.parse("2027-01-28T05:06:00.000Z");
export const META_TOKEN_WARN_MS = 14 * 24 * 60 * 60 * 1000;

export type MetaProbe = {
  status: "match" | "unconnected";
  linked: number | null;
  unlinked: number | null;
};

/** 期限の14日前（2027-01-14 14:06 JST）から不一致。ちょうどその時刻も不一致。 */
export function tokenExpiryStatus(now: Date): "match" | "mismatch" {
  return now.getTime() >= META_TOKEN_EXPIRES_AT_MS - META_TOKEN_WARN_MS ? "mismatch" : "match";
}

/** 空白と「院」を外した照合キー。画面の storeKey は使わない。 */
export function storeKey(name: string): string {
  return name.normalize("NFKC").replace(/[\s　]/g, "").replace(/院/g, "").toLowerCase();
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (c !== "\r") cell += c;
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

/** シートの「店舗」列。空欄は店に数えない。列が無ければ null。 */
export function sheetStoreNames(rows: string[][]): string[] | null {
  if (rows.length === 0) return null;
  const col = rows[0].findIndex((cell) => cell.trim() === "店舗");
  if (col < 0) return null;
  const names = new Set<string>();
  for (const row of rows.slice(1)) {
    const name = (row[col] ?? "").trim();
    if (name) names.add(name);
  }
  return [...names];
}

export function adsetNamesFromPage(json: unknown): { names: string[]; after: string | null } | null {
  if (!json || typeof json !== "object") return null;
  const data = (json as { data?: unknown }).data;
  if (!Array.isArray(data)) return null;
  const names: string[] = [];
  for (const row of data) {
    if (row && typeof row === "object" && typeof (row as { name?: unknown }).name === "string") {
      names.push((row as { name: string }).name);
    }
  }
  const after = (json as { paging?: { cursors?: { after?: unknown } } }).paging?.cursors?.after;
  return { names, after: typeof after === "string" && after ? after : null };
}

/**
 * 広告セット名を「/」で区切り、どれかの部分が店舗キーと完全一致する店を数える。
 * 部分一致にはしない（短い店名が長い店名に吸われないようにする）。
 */
export function countAccountStores(stores: string[], adsetNames: string[]): { linked: number; unlinked: number } {
  const keys = [...new Set(stores.map(storeKey).filter(Boolean))];
  let linked = 0;
  for (const key of keys) {
    const hit = adsetNames.some((name) => name.split("/").some((part) => storeKey(part) === key));
    if (hit) linked++;
  }
  return { linked, unlinked: keys.length - linked };
}

export function accountCountLines(probe: MetaProbe): string[] {
  if (probe.linked === null || probe.unlinked === null) return [];
  return [`meta.account-stores ${probe.linked}`, `meta.account-unlinked ${probe.unlinked}`];
}

async function discard(res: Response): Promise<void> {
  await res.arrayBuffer().catch(() => undefined);
}

async function listAdsetNames(token: string): Promise<string[] | null> {
  const names: string[] = [];
  let after: string | null = null;
  for (let page = 0; page < 20; page++) {
    const url = new URL(`https://graph.facebook.com/v21.0/act_${META_ACCOUNT_ID}/adsets`);
    url.searchParams.set("fields", "name");
    url.searchParams.set("limit", "200");
    if (after) url.searchParams.set("after", after);
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) {
      await discard(res);
      console.log(`meta-read-failed api ${res.status}`);
      return null;
    }
    let parsed: ReturnType<typeof adsetNamesFromPage>;
    try {
      parsed = adsetNamesFromPage(await res.json());
    } catch {
      console.log("meta-read-failed api");
      return null;
    }
    if (!parsed) {
      console.log("meta-read-failed api");
      return null;
    }
    names.push(...parsed.names);
    if (!parsed.after || parsed.after === after) break;
    after = parsed.after;
  }
  return names;
}

const EMPTY: MetaProbe = { status: "unconnected", linked: null, unlinked: null };

/** トークンが無い、シートかAPIが読めない、または広告セットの無い店があるときは未接続。 */
export async function probeMetaAccount(): Promise<MetaProbe> {
  const token = process.env.META_ACCESS_TOKEN;
  if (!token) {
    console.log("meta-read-failed token");
    return EMPTY;
  }
  try {
    const sheetUrl = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent("monet")}`;
    const sheetRes = await fetch(sheetUrl);
    if (!sheetRes.ok) {
      await discard(sheetRes);
      console.log("meta-read-failed sheet");
      return EMPTY;
    }
    const stores = sheetStoreNames(parseCsv(await sheetRes.text()));
    if (!stores || stores.length === 0) {
      console.log("meta-read-failed sheet");
      return EMPTY;
    }
    const adsets = await listAdsetNames(token);
    if (!adsets) return EMPTY;
    const counts = countAccountStores(stores, adsets);
    return {
      status: counts.unlinked === 0 ? "match" : "unconnected",
      linked: counts.linked,
      unlinked: counts.unlinked,
    };
  } catch {
    console.log("meta-read-failed api");
    return EMPTY;
  }
}
