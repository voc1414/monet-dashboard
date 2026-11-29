/**
 * 本番の GitHub Pages を Playwright で読む。
 * 戻すのは行番号と、突き合わせに使うフィールドだけ。ページの文言やエラー本文は出さない。
 */

import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { VerifySafeError } from "./compare";
import type { GbpFields, ScreenData, TaskFields } from "./evaluate";
import { TASK_NAME_TO_SLOT } from "./items";

const require = createRequire(resolve(dirname(fileURLToPath(import.meta.url)), "package.json"));

const DEFAULT_BASE = "https://voc1414.github.io/monet-dashboard/admin-view";

function joinUrl(base: string, path: string): string {
  return `${base.replace(/\/$/, "")}${path}`;
}

type Locator = {
  first: () => Locator;
  waitFor: (opts: { timeout: number }) => Promise<void>;
  evaluateAll: <T>(fn: (els: Element[], arg: never) => T, arg?: unknown) => Promise<T>;
  click: () => Promise<void>;
};

type Page = {
  goto: (url: string, opts: { waitUntil: "domcontentloaded"; timeout: number }) => Promise<unknown>;
  locator: (selector: string) => Locator;
  on: (event: string, handler: () => void) => void;
};

type Browser = { newContext: (opts: object) => Promise<{ newPage: () => Promise<Page>; close: () => Promise<void> }>; close: () => Promise<void> };

function chromiumFromInstalled(): { launch: (opts: object) => Promise<Browser> } {
  try {
    return require("playwright").chromium;
  } catch {
    throw new VerifySafeError("playwright-missing");
  }
}

export type ScreenMetrics = Record<string, string[]>;

function groupMetrics(rows: { id: string; slot: string; value: string }[]): ScreenMetrics {
  const grouped = new Map<string, { slot: string; value: string }[]>();
  for (const row of rows) {
    const list = grouped.get(row.id) ?? [];
    list.push(row);
    grouped.set(row.id, list);
  }
  const out: ScreenMetrics = {};
  for (const [id, list] of grouped) {
    out[id] = list.sort((a, b) => a.slot.localeCompare(b.slot)).map((row) => row.value);
  }
  return out;
}

async function readMetrics(page: Page): Promise<{ id: string; slot: string; value: string }[]> {
  return page.locator('[data-testid="verify-metric"], [data-testid="verify-metric-row"]').evaluateAll((els) => {
    const rows: { id: string; slot: string; value: string }[] = [];
    for (const el of els) {
      const id = el.getAttribute("data-verify-id");
      const value = el.getAttribute("data-verify-value");
      if (id && value != null) rows.push({ id, slot: el.getAttribute("data-verify-slot") || "", value });
      if (el.getAttribute("data-testid") === "verify-metric-row") {
        const slot = el.getAttribute("data-verify-slot") || "";
        for (const attr of el.getAttributeNames()) {
          const found = attr.match(/^data-verify-d(\d+)$/);
          if (!found) continue;
          rows.push({ id: `D${found[1]}`, slot, value: el.getAttribute(attr) || "" });
        }
      }
    }
    return rows;
  });
}

export async function readScreen(base = process.env.VERIFY_BASE_URL || DEFAULT_BASE): Promise<ScreenData & { metrics: ScreenMetrics }> {
  if (process.env.DEBUG?.includes("pw:")) delete process.env.DEBUG;
  const chromium = chromiumFromInstalled();
  let browser: Browser;
  try {
    browser = await chromium.launch({ headless: true, args: ["--disable-dev-shm-usage"] });
  } catch {
    throw new VerifySafeError("screen-read-failed");
  }
  const context = await browser.newContext({
    timezoneId: "Asia/Tokyo",
    locale: "ja-JP",
    viewport: { width: 1280, height: 900 },
  });
  const page = await context.newPage();
  page.on("console", () => undefined);
  page.on("pageerror", () => undefined);
  const screen: ScreenData & { metrics: ScreenMetrics } = { storeCount: null, syncedAt: null, gbp: null, tasks: null, metrics: {} };
  const found: { id: string; slot: string; value: string }[] = [];
  try {
    try {
      await page.goto(joinUrl(base, "/"), { waitUntil: "domcontentloaded", timeout: 60000 });
      await page.locator('[data-testid="verify-store-name"]:visible').first().waitFor({ timeout: 90000 });
      const names = await page.locator('[data-testid="verify-store-name"]:visible').evaluateAll((els) =>
        els.map((el) => (el.getAttribute("data-verify-name") || "").trim()).filter(Boolean),
      );
      if (names.length > 0) screen.storeCount = names.length;
      found.push(...(await readMetrics(page)));
      await page.goto(joinUrl(base, "/ads"), { waitUntil: "domcontentloaded", timeout: 60000 });
      await page.locator('[data-testid="verify-metric"]').first().waitFor({ timeout: 20000 }).catch(() => undefined);
      found.push(...(await readMetrics(page)));
      await page.goto(joinUrl(base, "/diagnosis"), { waitUntil: "domcontentloaded", timeout: 60000 });
      await page.locator('[data-testid="verify-metric"], [data-testid="verify-metric-row"]').first().waitFor({ timeout: 20000 }).catch(() => undefined);
      found.push(...(await readMetrics(page)));
    } catch {
      console.log("screen-read-failed stores");
    }
    try {
      await page.goto(joinUrl(base, "/auto-tasks"), { waitUntil: "domcontentloaded", timeout: 60000 });
      await page.locator('[data-testid="verify-tasks-root"]').waitFor({ timeout: 30000 });
      const synced = await page.locator('[data-testid="verify-tasks-root"]').evaluateAll((els) => els[0]?.getAttribute("data-verify-synced") || "");
      screen.syncedAt = synced || null;
      await page.locator('[data-testid="verify-task"]:visible').first().waitFor({ timeout: 30000 });
      const tasks = await page.locator('[data-testid="verify-task"]:visible').evaluateAll((els, nameToSlot) => {
        const out: Record<string, TaskFields> = {};
        for (const el of els) {
          if (!el.hasAttribute("data-verify-state")) continue;
          const n = (nameToSlot as Record<string, string>)[el.getAttribute("data-verify-task") || ""];
          if (!n) continue;
          out[n] = {
            at: el.getAttribute("data-verify-at") || "",
            state: el.getAttribute("data-verify-state") || "",
            count: el.getAttribute("data-verify-count") || "",
            reason: el.getAttribute("data-verify-reason") || "",
            next: el.getAttribute("data-verify-next") || "",
          };
        }
        return out;
      }, TASK_NAME_TO_SLOT);
      if (Object.keys(tasks).length > 0) screen.tasks = tasks;
    } catch {
      console.log("screen-read-failed tasks");
      screen.tasks = null;
      screen.syncedAt = null;
    }
    try {
      await page.locator('[data-testid="gbp-detail"] > summary').click();
      await page.locator('[data-testid="verify-gbp-row"]:visible').first().waitFor({ timeout: 20000 });
      const gbp = await page.locator('[data-testid="verify-gbp-row"]:visible').evaluateAll((els) => {
        const out: Record<string, GbpFields> = {};
        for (const el of els) {
          if (!el.hasAttribute("data-verify-posts")) continue;
          const n = el.getAttribute("data-verify-slot") || "";
          if (!n) continue;
          out[n] = {
            posts: el.getAttribute("data-verify-posts") || "",
            photos: el.getAttribute("data-verify-photos") || "",
            lastPost: el.getAttribute("data-verify-last-post") || "",
            lastPhoto: el.getAttribute("data-verify-last-photo") || "",
            state: el.getAttribute("data-verify-state") || "",
          };
        }
        return out;
      });
      if (Object.keys(gbp).length > 0) screen.gbp = gbp;
      found.push(...(await readMetrics(page)));
    } catch {
      console.log("screen-read-failed gbp");
      screen.gbp = null;
    }
    screen.metrics = groupMetrics(found);
  } finally {
    await context.close().catch(() => undefined);
    await browser.close().catch(() => undefined);
  }
  return screen;
}
