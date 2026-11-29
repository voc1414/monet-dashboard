/**
 * 開店日で営業中の店をエリアに分ける。
 * client/src/data/storeMaster.ts の openedAreaStores と同じ計算。
 * 写しは同期のたびに作り直されるので、固定の店一覧はこちらに渡す。
 */
export type OpenedStore = {
  name: string;
  area: string;
  openedOn: string | null;
};

export function openedAreaStoresFrom(
  master: readonly OpenedStore[],
  today?: string,
): { area: string; stores: string[] }[] {
  const d = today || new Date().toISOString().slice(0, 10);
  const opened = master.filter((s) => !!s.openedOn && s.openedOn <= d);
  const byArea = new Map<string, OpenedStore[]>();
  for (const s of [...opened].sort((a, b) => (a.openedOn || "").localeCompare(b.openedOn || ""))) {
    const list = byArea.get(s.area) || [];
    list.push(s);
    byArea.set(s.area, list);
  }
  return Array.from(byArea.entries()).map(([area, stores]) => ({
    area,
    stores: stores.map((s) => s.name),
  }));
}
