/**
 * 本番の GitHub Pages を Playwright で読む。
 * 戻すのは項目ID・ランプ・店舗名の集合だけ。ページの文言やエラー本文は出さない。
 */

import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { VerifySafeError } from "./compare";
import type { ScreenData } from "./evaluate";
import { TASK_NAME_TO_ID } from "./items";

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

async function readAttr(page: Page, selector: string, attr: string): Promise<string[]> {
  return page.locator(selector).evaluateAll(
    (els, name) => els.map((el) => (el.getAttribute(name) || "").trim()).filter(Boolean),
    attr,
  );
}

export async function readScreen(base = process.env.VERIFY_BASE_URL || DEFAULT_BASE): Promise<ScreenData> {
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
  const screen: ScreenData = { stores: null, syncedAt: null, tasks: null, gbp: null };
  try {
    try {
      await page.goto(joinUrl(base, "/"), { waitUntil: "domcontentloaded", timeout: 60000 });
      await page.locator('[data-testid="verify-store-name"]:visible').first().waitFor({ timeout: 90000 });
      const names = await readAttr(page, '[data-testid="verify-store-name"]:visible', "data-verify-name");
      const areas = await readAttr(page, '[data-testid="verify-store-area"]:visible', "data-verify-name");
      if (names.length > 0) screen.stores = { names, areas };
    } catch {
      console.log("screen-read-failed stores");
    }
    try {
      await page.goto(joinUrl(base, "/auto-tasks"), { waitUntil: "domcontentloaded", timeout: 60000 });
      await page.locator('[data-testid="verify-tasks-root"]').waitFor({ timeout: 30000 });
      const synced = await page.locator('[data-testid="verify-tasks-root"]').evaluateAll((els) => els[0]?.getAttribute("data-verify-synced") || "");
      screen.syncedAt = synced || null;
      await page.locator('[data-testid="verify-task"]:visible').first().waitFor({ timeout: 30000 });
      screen.tasks = await page.locator('[data-testid="verify-task"]:visible').evaluateAll((els, nameToId) => {
        const out: Record<string, string> = {};
        for (const el of els) {
          const id = nameToId[el.getAttribute("data-verify-task") || ""];
          const lamp = el.getAttribute("data-verify-lamp") || "";
          if (id && lamp) out[id] = lamp;
        }
        return out;
      }, TASK_NAME_TO_ID);
    } catch {
      console.log("screen-read-failed tasks");
      screen.tasks = null;
      screen.syncedAt = null;
    }
    try {
      await page.locator('[data-testid="gbp-detail"] > summary').click();
      await page.locator('[data-testid="verify-gbp-store"]:visible').first().waitFor({ timeout: 20000 });
      screen.gbp = await page.locator('[data-testid="verify-gbp-store"]:visible').evaluateAll((els) => {
        const out: Record<string, string> = {};
        for (const el of els) {
          const store = (el.textContent || "").replace(/\s+/g, " ").trim();
          const lamp = el.getAttribute("data-verify-lamp") || "";
          if (store && lamp) out[store] = lamp;
        }
        return out;
      });
    } catch {
      console.log("screen-read-failed gbp");
      screen.gbp = null;
    }
  } finally {
    await context.close().catch(() => undefined);
    await browser.close().catch(() => undefined);
  }
  return screen;
}
