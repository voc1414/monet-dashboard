/**
 * スタッフ表示の「月末報告書 未提出」欄：ファンくるの担当者名を行に足す部分（StaffList の surveyOnlyStaffAll から切り出し）。
 * 決まりは切り出す前と同じ。行を新しく作るときの名前だけ fankuruRowName を使う
 * （店舗を限った打ち間違い＝福島院「miki」は名簿の表示名「Mika」で行にする。2026-11-30 林さん「mikiの紐づけもやってOK」）。
 */
import { matchesStylist, normalizeStylistName, fankuruRowName } from "@/hooks/useFankuruData";
import { npsStaffKey } from "@/lib/npsStaffMatch";
import { isRetiredInRoster, isHiddenInPublicSummary } from "@/lib/newBadge";

export type SurveyOnlyRow = { name: string; store: string; fankuruCount: number };

/**
 * @param found NPS名から作った行（店舗＋名前のキー）。ここにファンくるの分を足す（中身を書き換える）
 * @param fankuruAllData 店舗 → ファンくるPDF
 * @param months 期間（"all" なら絞らない）
 * @param isReported その担当者名が今期の報告書の人に当たるか
 */
export function addFankuruSurveyOnlyRows(
  found: Map<string, SurveyOnlyRow>,
  fankuruAllData: Record<string, Array<{ stylist?: string; yearMonth?: string }>>,
  months: string[] | "all",
  isReported: (name: string, store: string) => boolean
): void {
  for (const [store, pdfs] of Object.entries(fankuruAllData)) {
    for (const pdf of pdfs) {
      if (!pdf.stylist || pdf.stylist.trim() === "") continue;
      if (months !== "all" && !months.includes(pdf.yearMonth ?? "")) continue;
      if (isReported(pdf.stylist, store) || isReported(normalizeStylistName(pdf.stylist), store)) continue;
      const existing = Array.from(found.values()).find(
        (e) =>
          e.store === store &&
          (matchesStylist(pdf.stylist!, e.name, store) ||
            npsStaffKey(e.name, store) === npsStaffKey(normalizeStylistName(pdf.stylist!), store))
      );
      if (existing) {
        existing.fankuruCount++;
      } else {
        const name = fankuruRowName(store, pdf.stylist);
        found.set(npsStaffKey(name, store), { name, store, fankuruCount: 1 });
      }
    }
  }
}

/**
 * 「月末報告書 未提出」欄から退職者を外す。名簿で「退職」なら退職月が空欄でも、どの期間（全期間・各月）でも出さない
 * （2026-11-30 林さん指示「退職した人は全期間でも隠して」。管理者の「月末報告書なし」行・アンケート一覧と同じ isRetiredInRoster）。
 * 詳細ページは変えない（直接開けば今までどおり見られる）。
 */
export function hideRetiredSurveyOnlyRows<T extends { name: string; store: string }>(rows: T[]): T[] {
  return rows.filter((e) => !isRetiredInRoster(e.name, e.store) && !isHiddenInPublicSummary(e.name, e.store));
}
