/**
 * データ点検「サロンボードに着地しない」の判定。
 *
 * 月末報告書の名前とサロンボードの担当名を「店舗＋名前」で突き合わせる。サロンボード側は当時の表示名のまま残るので、
 * 表示名が変わった人（姪浜院のころの「山田 沙也香」＝今の「Yamada」）は、その店舗に限った別名
 * （stylistAlias.ts の STORE_SCOPED_EXCEPTIONS）でもつなぐ。別名を全店舗に広げると別人が混ざるため、店舗が違えば使わない。
 */
import { stylistKey } from "@/hooks/useSalonBoardStylistData";
import { storeScopedDisplayName } from "@/lib/stylistAlias";

/** その店舗でその人を指すキー（書かれた名前と、店舗を限った別名があれば今の表示名） */
function landingKeys(store: string, name: string): string[] {
  const scoped = storeScopedDisplayName(store, name);
  return (scoped ? [name, scoped] : [name]).map((n) => `${store}__${stylistKey(n)}`);
}

/** サロンボード実績の行から、着地先のキーを作る */
export function boardLandingKeys(rows: readonly { storeName: string; stylist: string }[]): Set<string> {
  return new Set(rows.flatMap((r) => landingKeys(r.storeName, r.stylist)));
}

/** 月末報告書のその名前が、同じ店舗のサロンボード実績のどれかに着地するか */
export function landsOnSalonBoard(boardKeys: ReadonlySet<string>, store: string, name: string): boolean {
  return landingKeys(store, name).some((k) => boardKeys.has(k));
}
