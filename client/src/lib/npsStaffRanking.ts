import { npsStaffKey } from "@/lib/npsStaffMatch";

export function rankNpsStaff(
  records: readonly { staff: string; storeShort: string; npsScore: number }[],
) {
  const groups = new Map<string, { name: string; store: string; count: number; balance: number }>();
  for (const record of records) {
    const name = record.staff.trim();
    const store = record.storeShort.trim();
    const score = record.npsScore;
    if (!name || name === "選択しない" || !store || !Number.isInteger(score) || score < 0 || score > 10) continue;
    const key = npsStaffKey(name, store);
    const group = groups.get(key) ?? { name, store, count: 0, balance: 0 };
    group.count++;
    group.balance += score >= 9 ? 1 : score <= 6 ? -1 : 0;
    groups.set(key, group);
  }
  const sorted = Array.from(groups.values(), ({ balance, ...item }) => ({
    ...item, score: Math.round(100 * balance / item.count),
  })).sort((a, b) => b.score - a.score || b.count - a.count || a.name.localeCompare(b.name, "ja"));
  let rank = 0;
  return sorted.map((row, index) => {
    if (index === 0 || row.score !== sorted[index - 1].score) rank = index + 1;
    return { ...row, rank };
  });
}
