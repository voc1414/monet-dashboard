/**
 * 採用画面の店の窓を1店ずつ開いて、表示されている行だけを読む（R15〜R17）。
 * 読むのは見出し・ラベル・人数。「在籍の人」（名前の一覧）は読まない。結果やログには店舗名も出さない。
 */
import type { RecruitDetailScreen } from "./recruitDetail";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyPage = any;

const BUTTONS = 'section[aria-label="店舗のそろい具合"] button[data-testid="verify-recruit-row"]';

export async function readRecruitDetailScreen(page: AnyPage): Promise<RecruitDetailScreen | null> {
  // 100%の店は畳んであるので開く（開かないとボタンが押せない）
  await page.locator('section[aria-label="店舗のそろい具合"] details').evaluateAll((els: Element[]) => {
    for (const el of els) el.setAttribute("open", "");
  });
  const buttons = page.locator(BUTTONS);
  const total = await buttons.count();
  if (total === 0) return null;
  const noDialog: string[] = await page.locator('[data-testid="verify-recruit-row"]').evaluateAll((els: Element[]) => {
    const res: string[] = [];
    for (const el of els) if (el.tagName !== "BUTTON") res.push(el.getAttribute("data-verify-store") || "");
    return res;
  });
  const out: RecruitDetailScreen = { stores: {}, buttons: [], noDialog };
  for (let i = 0; i < total; i++) {
    const button = buttons.nth(i);
    const store = (await button.getAttribute("data-verify-store")) || "";
    out.buttons.push(store);
    try {
      await button.click({ timeout: 10000 });
      const detail = page.locator('[role="dialog"] [data-testid="recruit-detail"]');
      await detail.waitFor({ timeout: 10000 });
      // 関数を中で定義しない（tsx の変換で付く補助関数がブラウザ側に無く失敗する）
      const lines: string[] = await detail.evaluate((root: Element) => {
        const res: string[] = [];
        const sections = Array.from(root.querySelectorAll("section[aria-label]"));
        for (const sec of sections) {
          const title = sec.getAttribute("aria-label") || "";
          if (title === "在籍の人") continue;
          const items = Array.from(sec.querySelectorAll(":scope > ul > li"));
          for (const li of items) {
            const spans = Array.from(li.children).filter((c) => c.tagName === "SPAN");
            if (spans.length !== 2) continue;
            res.push(`${title}|${(spans[0].textContent || "").trim()}|${(spans[1].textContent || "").trim()}`);
          }
        }
        return res;
      });
      if (!(store in out.stores)) out.stores[store] = lines;
      await page.keyboard.press("Escape");
      await detail.waitFor({ state: "detached", timeout: 10000 }).catch(() => undefined);
    } catch {
      if (!(store in out.stores)) out.stores[store] = null;
      await page.keyboard.press("Escape").catch(() => undefined);
    }
  }
  return out;
}
