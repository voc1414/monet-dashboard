type Snapshot = { date: string; botId: string; tagId: string; category: string };
type SnapshotGap = { date: string; missingTags: number };

const DAY = 86_400_000;

function dateOffset(ymd: string, days: number) {
  const ms = Date.parse(`${ymd}T00:00:00Z`);
  return Number.isFinite(ms) ? new Date(ms + days * DAY).toISOString().slice(0, 10) : "";
}

/** Flag partial dates only. A tag must be present on both adjacent calendar dates.
 * This does not label a newly introduced or retired tag as missing, does not infer
 * anything about today's still-open feed, and does not change any metric values.
 */
export function lineSnapshotGaps(
  rows: readonly Snapshot[],
  since: string,
  until: string,
  today: string,
): SnapshotGap[] {
  const byDay = new Map<string, Set<string>>();
  for (const r of rows) {
    if (!r.date || !r.botId || !r.tagId || !r.category || r.date >= today) continue;
    const tags = byDay.get(r.date) ?? new Set<string>();
    tags.add(JSON.stringify([r.botId, r.category, r.tagId]));
    byDay.set(r.date, tags);
  }
  return [...byDay].sort(([a], [b]) => a.localeCompare(b)).flatMap(([date, current]) => {
    if (date < since || date > until) return [];
    const prev = byDay.get(dateOffset(date, -1));
    const next = byDay.get(dateOffset(date, 1));
    if (!prev || !next) return [];
    let missingTags = 0;
    for (const key of prev) if (next.has(key) && !current.has(key)) missingTags++;
    return missingTags ? [{ date, missingTags }] : [];
  });
}
