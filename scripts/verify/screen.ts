/**
 * 本番の GitHub Pages を Playwright で読む。
 * 戻すのは行番号と、突き合わせに使うフィールドだけ。ページの文言やエラー本文は出さない。
 */

import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { VerifySafeError } from "./compare";
import type { GbpFields, ScreenData, TaskFields } from "./evaluate";
import type { RecruitScreen } from "./recruit";
import { TASK_NAME_TO_SLOT } from "./items";
import { readRecruitDetailScreen } from "./recruitDetailScreen";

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
  const screen: ScreenData = { storeCount: null, syncedAt: null, gbp: null, tasks: null, recruit: null };
  try {
    try {
      await page.goto(joinUrl(base, "/"), { waitUntil: "domcontentloaded", timeout: 60000 });
      await page.locator('[data-testid="verify-store-name"]:visible').first().waitFor({ timeout: 90000 });
      const names = await page.locator('[data-testid="verify-store-name"]:visible').evaluateAll((els) =>
        els.map((el) => (el.getAttribute("data-verify-name") || "").trim()).filter(Boolean),
      );
      if (names.length > 0) screen.storeCount = names.length;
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
    } catch {
      console.log("screen-read-failed gbp");
      screen.gbp = null;
    }
    try {
      screen.recruit = await readRecruitScreen(page, base);
    } catch {
      console.log("screen-read-failed recruit");
      screen.recruit = null;
    }
    try {
      // 採用画面を開いたまま、店の窓を1店ずつ読む（R15〜R17）
      screen.recruitDetail = screen.recruit ? await readRecruitDetailScreen(page) : null;
    } catch {
      console.log("screen-read-failed recruit-detail");
      screen.recruitDetail = null;
    }
  } finally {
    await context.close().catch(() => undefined);
    await browser.close().catch(() => undefined);
  }
  return screen;
}

/** 採用画面。属性の数字だけを読む（店舗名は照合のキーとしてだけ使い、結果には出さない） */
async function readRecruitScreen(page: Page, base: string): Promise<RecruitScreen | null> {
  await page.goto(joinUrl(base, "/recruit"), { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.locator('[data-testid="verify-recruit-root"]').waitFor({ timeout: 30000 });
  const root = await page.locator('[data-testid="verify-recruit-root"]').evaluateAll((els) => {
    const el = els[0];
    if (!el) return null;
    // 関数を中で定義しない（tsx の変換で付く補助関数がブラウザ側に無く失敗する）
    return {
      rows: el.getAttribute("data-verify-rows") || "",
      counted: el.getAttribute("data-verify-counted") || "",
      ended: el.getAttribute("data-verify-ended") || "",
      stages: el.getAttribute("data-verify-stages") || "",
      gap: el.getAttribute("data-verify-gap") || "",
      reviewPending: el.getAttribute("data-verify-review-pending") || "",
    };
  });
  if (!root || !root.rows) return null;
  const stores = await page.locator('[data-testid="verify-recruit-row"], [data-testid="verify-recruit-total"]').evaluateAll((els) => {
    const out: Record<string, { active: string; planned: string; selecting: string; naitei: string }> = {};
    for (const el of els) {
      const store = el.getAttribute("data-verify-store") || "";
      if (!store) continue;
      out[store] = {
        active: el.getAttribute("data-verify-active") || "",
        planned: el.getAttribute("data-verify-planned") || "",
        selecting: el.getAttribute("data-verify-selecting") || "",
        naitei: el.getAttribute("data-verify-naitei") || "",
        seats: el.getAttribute("data-verify-seats") || "",
        ideal: el.getAttribute("data-verify-ideal") || "",
        idealSource: el.getAttribute("data-verify-ideal-source") || "",
        remaining: el.getAttribute("data-verify-remaining") || "",
      };
    }
    return out;
  });
  return { ...root, stores };
}
