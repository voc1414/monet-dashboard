/**
 * Notion を読むだけ。query 以外は呼ばない。失敗しても応答本文は出さない。
 * 画面の写しに使っていない列（本文・理由・写真URLなど）はここで捨てる。
 */

import type { GbpRow, StoreRow, TaskRow } from "./evaluate";
import type { RecruitRow, RecruitSource } from "./recruit";
import type { RosterPerson } from "./nps";
import { STAFF_MASTER } from "../../client/src/data/staffMaster";
import { indexPublishedStaff, resolveStaffEmployment, staffIdentityKey } from "../lib/staffEmployment.mjs";

/** 「全スタッフ一覧」。採用画面の照合に使う。名前・かなは読まない。確認待ち件数のために事前ヒアリング日時だけ読む（結果には出さない） */
const STAFF_DB = "2dfab44d3cb98031a890e8de4ed0d1ff";
const STORE_DB = "354ab44d3cb98068ad2ac3a3aa2e2af2";
const TASK_DS = process.env.NOTION_TASK_LOG_DS || "424ab44d-3cb9-8195-b5be-000b7cc75cb3";
const GBP_DS = process.env.NOTION_GBP_HISTORY_DS || "424ab44d-3cb9-81af-aafe-000b3282c1f8";

type Page = { properties?: Record<string, Prop> };
type Prop = {
  type?: string;
  title?: { plain_text?: string }[];
  rich_text?: { plain_text?: string }[];
  select?: { name?: string } | null;
  date?: { start?: string | null } | null;
  number?: number | null;
};

function textOf(parts: { plain_text?: string }[] | undefined): string {
  return (parts ?? []).map((t) => t.plain_text ?? "").join("").trim();
}

function typed(p: Prop | undefined): string {
  if (!p) return "";
  if (p.type === "title") return textOf(p.title);
  if (p.type === "rich_text") return textOf(p.rich_text);
  if (p.type === "select") return p.select?.name ?? "";
  if (p.type === "date") return p.date?.start ?? "";
  if (p.type === "number") return "";
  return textOf(p.rich_text ?? p.title);
}

function numberOf(p: Prop | undefined): number | null {
  if (!p || p.type !== "number" || typeof p.number !== "number") return null;
  return p.number;
}

async function queryAll(url: string, version: string, token: string, body: Record<string, unknown>, label: string): Promise<Page[] | null> {
  const pages: Page[] = [];
  let cursor: string | undefined;
  try {
    for (let i = 0; i < 20; i++) {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Notion-Version": version,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ...body, page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) }),
      });
      if (!res.ok) {
        await res.arrayBuffer().catch(() => undefined);
        console.log(`notion-read-failed ${label} ${res.status}`);
        return null;
      }
      const json = (await res.json()) as { results?: Page[]; has_more?: boolean; next_cursor?: string | null };
      pages.push(...(json.results ?? []));
      cursor = json.has_more && json.next_cursor ? json.next_cursor : undefined;
      if (!cursor) break;
    }
    return pages;
  } catch {
    console.log(`notion-read-failed ${label}`);
    return null;
  }
}

function toStore(page: Page): StoreRow | null {
  const props = page.properties ?? {};
  const name = textOf(props["名前"]?.title ?? props["名前"]?.rich_text).trim();
  const areaRaw = (props["エリア"]?.select?.name ?? "").trim();
  const area = areaRaw ? `${areaRaw}エリア` : "";
  const opened = props["開店日"]?.date?.start ?? null;
  const openedOn = opened ? opened.slice(0, 10) : null;
  if (!name || !area) return null;
  return {
    name,
    area,
    openedOn,
    seats: numberOf(props["席数"]),
    idealStaff: numberOf(props["理想社員"]),
    idealPart: numberOf(props["理想パート"]),
  };
}

function toTask(page: Page): TaskRow | null {
  const props = page.properties ?? {};
  const row = {
    at: typed(props["日時"]),
    task: typed(props["タスク"]),
    result: typed(props["結果"]),
    count: numberOf(props["件数"]),
    reason: scrubReason(typed(props["理由"])),
  };
  if (!row.at || !row.task || !row.result) return null;
  return row;
}

/** 写しと同じ伏せ方。本文は取らない。ログにも出さない。 */
function scrubReason(value: string): string {
  return value
    .replace(/accounts\/\d+(\/locations\/\d+)?/g, "accounts/…")
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "（メール）")
    .replace(/\b\d{7,}\b/g, "…")
    .slice(0, 160);
}

function toGbp(page: Page): GbpRow | null {
  const props = page.properties ?? {};
  const row = {
    at: typed(props["日時"]),
    // 2026-12-07 林さん「本通院ではなく本通り院」。GBP側の記録に旧表記が残るのでそろえる
    store: typed(props["院"]) === "本通院" ? "本通り院" : typed(props["院"]),
    kind: typed(props["種類"]),
    result: typed(props["結果"]),
  };
  if (!row.at || !row.store || !row.kind || !row.result) return null;
  return row;
}

function toRecruit(page: Page & { properties?: Record<string, Prop & { checkbox?: boolean }> }): RecruitRow {
  const props = page.properties ?? {};
  const sel = (name: string) => (props[name]?.select?.name ?? "").trim();
  return {
    store: sel("店舗"),
    hope: sel("希望店舗"),
    employment: sel("雇用形態"),
    stage: sel("採用・在籍"),
    oldStatus: sel("採用ステータス"),
    dashboardTarget: (props["ダッシュボード対象"] as { checkbox?: boolean } | undefined)?.checkbox === true,
    hearingAt: props["事前ヒアリング日時"]?.date?.start ?? "",
  };
}

/** 採用・在籍のスキーマの選択肢。取れなければ null */
async function readStageOptions(token: string): Promise<string[] | null> {
  try {
    const res = await fetch(`https://api.notion.com/v1/databases/${STAFF_DB}`, {
      headers: { Authorization: `Bearer ${token}`, "Notion-Version": "2022-06-28" },
    });
    if (!res.ok) {
      await res.arrayBuffer().catch(() => undefined);
      console.log(`notion-read-failed recruit-schema ${res.status}`);
      return null;
    }
    const json = (await res.json()) as { properties?: Record<string, { select?: { options?: { name?: string }[] } }> };
    return (json.properties?.["採用・在籍"]?.select?.options ?? []).map((o) => o.name ?? "");
  } catch {
    console.log("notion-read-failed recruit-schema");
    return null;
  }
}

export async function readRecruit(token: string): Promise<RecruitSource | null> {
  const [pages, stageOptions] = await Promise.all([
    queryAll(`https://api.notion.com/v1/databases/${STAFF_DB}/query`, "2022-06-28", token, {}, "recruit"),
    readStageOptions(token),
  ]);
  if (!pages || !stageOptions || pages.length === 0) return null;
  return { rows: pages.map(toRecruit), stageOptions };
}

export async function readSources(): Promise<{ stores: StoreRow[] | null; tasks: TaskRow[] | null; gbp: GbpRow[] | null; recruit: RecruitSource | null }> {
  const token = process.env.NOTION_TOKEN;
  if (!token) {
    console.log("notion-read-failed token");
    return { stores: null, tasks: null, gbp: null, recruit: null };
  }
  const [storePages, taskPages, gbpPages, recruit] = await Promise.all([
    queryAll(`https://api.notion.com/v1/databases/${STORE_DB}/query`, "2022-06-28", token, {}, "stores"),
    queryAll(
      `https://api.notion.com/v1/data_sources/${TASK_DS}/query`,
      "2025-09-03",
      token,
      { sorts: [{ property: "日時", direction: "descending" }] },
      "tasks",
    ),
    queryAll(
      `https://api.notion.com/v1/data_sources/${GBP_DS}/query`,
      "2025-09-03",
      token,
      { sorts: [{ property: "日時", direction: "descending" }] },
      "gbp",
    ),
    readRecruit(token),
  ]);
  const stores = storePages ? storePages.map(toStore).filter((s): s is StoreRow => s !== null) : null;
  return {
    stores: stores && stores.length > 0 ? stores : null,
    tasks: taskPages ? taskPages.map(toTask).filter((s): s is TaskRow => s !== null) : null,
    gbp: gbpPages ? gbpPages.map(toGbp).filter((s): s is GbpRow => s !== null) : null,
    recruit,
  };
}

/**
 * NPS 照合用の名簿（ダッシュボード対象の行だけ。スタッフ一覧の写しと同じ範囲）。
 * 名前・表示名・かなは照合のキーにだけ使い、結果やログには出さない。
 * 退職の判定は写しと同じ。矛盾するときだけ直近の確定表示を保つ。
 */
export async function readRoster(token = process.env.NOTION_TOKEN): Promise<RosterPerson[] | null> {
  if (!token) {
    console.log("notion-read-failed token");
    return null;
  }
  const pages = await queryAll(
    `https://api.notion.com/v1/databases/${STAFF_DB}/query`,
    "2022-06-28",
    token,
    { filter: { property: "ダッシュボード対象", checkbox: { equals: true } } },
    "roster",
  );
  if (!pages) return null;
  const previous = indexPublishedStaff(STAFF_MASTER);
  const out = pages
    .flatMap((page) => {
      const p = page.properties ?? {};
      const name = typed(p["名前"]);
      const store = typed(p["店舗"]);
      const employment = resolveStaffEmployment(typed(p["採用・在籍"]), typed(p["進捗"]),
        typed(p["退職月"]), previous.get(staffIdentityKey(name, store)));
      if (!name || !employment.status) return [];
      return [{
        name,
        displayName: typed(p["サロンボード表示名"]) || name,
        kana: typed(p["かな"]).replace(/[\s　]+/g, " "),
        store,
        retired: employment.status === "retired",
        retiredMonth: employment.retiredMonth,
        // 店舗を移った人だけ書く列（例「土橋院 〜2026-11 / 本通り院 2026-12〜」）。列が無い・空なら名簿の店舗だけで見る
        storeHistory: typed(p["店舗の履歴"]),
      }];
    });
  return out.length > 0 ? out : null;
}
