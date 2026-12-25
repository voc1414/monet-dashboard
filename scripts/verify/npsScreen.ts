/**
 * NPS 照合の画面側。本番の管理者版・スタッフ版の /staff と /survey、管理者版の店舗一覧（/）を開き、期間を1つずつ選んで
 * 行の data-verify-* 属性だけを読む。名前は照合のキーとしてだけ使い、ログや結果には出さない。
 */

import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { NpsScreen, NpsScreenRow, NpsScreenView, NpsStoreRow, NpsStoreView } from "./nps";

const require = createRequire(resolve(dirname(fileURLToPath(import.meta.url)), "package.json"));

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyPage = any;

const ADMIN_BASE = "https://voc1414.github.io/monet-dashboard/admin-view";
const STAFF_BASE = "https://voc1414.github.io/monet-dashboard";

function monthLabel(ym: string): string {
  return `${ym.slice(0, 4)}年${parseInt(ym.slice(5), 10)}月`;
}

async function pick(page: AnyPage, index: number, name: string): Promise<boolean> {
  try {
    await page.locator('button[role="combobox"]').nth(index).click({ timeout: 15000 });
    await page.waitForTimeout(300);
    await page.getByRole("option", { name, exact: true }).click({ timeout: 5000 });
    await page.waitForTimeout(2500);
    return true;
  } catch {
    await page.keyboard.press("Escape").catch(() => undefined);
    return false;
  }
}

async function selectPeriod(page: AnyPage, period: string): Promise<boolean> {
  if (period === "all") {
    if (!(await pick(page, 0, "全期間"))) return false;
    const first = await page.locator('button[role="combobox"]').nth(0).innerText().catch(() => "");
    return first.includes("全期間");
  }
  if (!(await pick(page, 0, "指定月"))) return false;
  if (!(await pick(page, 1, monthLabel(period)))) return false;
  const second = await page.locator('button[role="combobox"]').nth(1).innerText().catch(() => "");
  return second.includes(monthLabel(period));
}

async function readRows(page: AnyPage, kind: "staff" | "survey"): Promise<NpsScreenRow[]> {
  const selector = kind === "staff" ? "[data-verify-nps-row]" : "[data-verify-survey-row]";
  return page.locator(selector).evaluateAll((els: Element[]) =>
    els.map((el) => ({
      name: el.getAttribute("data-verify-name") || "",
      store: el.getAttribute("data-verify-store") || "",
      count: Number(el.getAttribute("data-verify-nps-count") || "0"),
      score: el.getAttribute("data-verify-nps-score") || "",
      fankuru: Number(el.getAttribute("data-verify-fankuru") || "0"),
      kind: el.getAttribute("data-verify-nps-row") || "survey",
    })),
  );
}

async function readStoreRows(page: AnyPage): Promise<NpsStoreRow[]> {
  return page.locator("[data-verify-store-nps-row]").evaluateAll((els: Element[]) =>
    els.map((el) => ({
      store: el.getAttribute("data-verify-store") || "",
      count: Number(el.getAttribute("data-verify-nps-count") || "0"),
      score: el.getAttribute("data-verify-nps-score") || "",
    })),
  );
}

type PageRead = { rows: NpsScreenView; stores: NpsStoreView };

async function readView(browser: AnyPage, url: string, kind: "staff" | "survey" | "home", periods: string[]): Promise<PageRead | null> {
  const context = await browser.newContext({ timezoneId: "Asia/Tokyo", locale: "ja-JP", viewport: { width: 1400, height: 1000 } });
  const page = await context.newPage();
  page.on("console", () => undefined);
  page.on("pageerror", () => undefined);
  const out: PageRead = { rows: {}, stores: {} };
  try {
    await page.goto(url, { waitUntil: "networkidle", timeout: 90000 });
    await page.waitForTimeout(6000);
    for (const period of periods) {
      const ok = await selectPeriod(page, period);
      if (kind !== "home") out.rows[period] = ok ? await readRows(page, kind) : null;
      if (kind !== "staff") out.stores[period] = ok ? await readStoreRows(page) : null;
    }
    return out;
  } catch {
    console.log(`screen-read-failed nps-${kind}`);
    return null;
  } finally {
    await context.close().catch(() => undefined);
  }
}

export async function readNpsScreen(staffPeriods: string[], surveyPeriods: string[]): Promise<NpsScreen | null> {
  const admin = (process.env.VERIFY_BASE_URL || ADMIN_BASE).replace(/\/$/, "");
  const staff = (process.env.VERIFY_STAFF_BASE_URL || STAFF_BASE).replace(/\/$/, "");
  let chromium: { launch: (o: object) => Promise<AnyPage> };
  try {
    chromium = require("playwright").chromium;
  } catch {
    console.log("screen-read-failed nps-playwright");
    return null;
  }
  const browser = await chromium.launch({ headless: true, args: ["--disable-dev-shm-usage"] });
  try {
    const [adminStaff, staffStaff, adminSurvey, staffSurvey, home] = await Promise.all([
      readView(browser, `${admin}/staff`, "staff", staffPeriods),
      readView(browser, `${staff}/staff`, "staff", staffPeriods),
      readView(browser, `${admin}/survey`, "survey", surveyPeriods),
      readView(browser, `${staff}/survey`, "survey", surveyPeriods),
      readView(browser, `${admin}/`, "home", surveyPeriods),
    ]);
    return {
      adminStaff: adminStaff?.rows ?? null, staffStaff: staffStaff?.rows ?? null,
      adminSurvey: adminSurvey?.rows ?? null, staffSurvey: staffSurvey?.rows ?? null,
      adminSurveyStores: adminSurvey?.stores ?? null, staffSurveyStores: staffSurvey?.stores ?? null, homeStores: home?.stores ?? null,
    };
  } finally {
    await browser.close().catch(() => undefined);
  }
}
