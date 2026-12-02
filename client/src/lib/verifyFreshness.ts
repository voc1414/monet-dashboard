/**
 * 照合結果（public/verify/latest.json）の読み方。
 * 画面に出すのは時刻と、不一致・データなしの件数だけ。
 * 26時間を過ぎたら止まっているとみなす（「過ぎたら」なので、ちょうど26時間はまだ赤にしない）。
 */

export const VERIFY_STALE_MS = 26 * 60 * 60 * 1000;

export type VerifyStatus = "match" | "mismatch" | "nodata";

export type VerifyItem = { id: string; status: VerifyStatus };

export type VerifyFile = {
  checkedAt: string | null;
  items: VerifyItem[];
};

const STATUSES = new Set<VerifyStatus>(["match", "mismatch", "nodata"]);

/**
 * 項目IDの形。読める形を広げるときも、ここに1つずつ足す（「英大文字で始まる何でも」にはしない）。
 * NPS-[LS][0-9]+ は NPS照合の3項目（NPS-L1・NPS-L2・NPS-S1）。
 * 定時起動（GAS）の VERIFY_ID_RE と同じ形に揃える。
 */
export const VERIFY_ID_RE = /^(?:[A-Z][0-9]+(?:\.[0-9]{2})?|sync\.[a-z0-9-]+|NPS-[LS][0-9]+)$/;

export function parseVerifyFile(raw: unknown): VerifyFile | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (o.checkedAt !== null && typeof o.checkedAt !== "string") return null;
  if (typeof o.checkedAt === "string" && Number.isNaN(Date.parse(o.checkedAt))) return null;
  if (!Array.isArray(o.items)) return null;
  const items: VerifyItem[] = [];
  for (const it of o.items) {
    if (!it || typeof it !== "object") return null;
    const id = (it as { id?: unknown }).id;
    const status = (it as { status?: unknown }).status;
    if (typeof id !== "string" || !VERIFY_ID_RE.test(id)) return null;
    if (typeof status !== "string" || !STATUSES.has(status as VerifyStatus)) return null;
    items.push({ id, status: status as VerifyStatus });
  }
  return { checkedAt: o.checkedAt as string | null, items };
}

export function isVerifyStale(checkedAt: string | null, now: Date): boolean {
  if (!checkedAt) return true;
  const t = Date.parse(checkedAt);
  if (Number.isNaN(t)) return true;
  return now.getTime() - t > VERIFY_STALE_MS;
}

export function verifyProblemCounts(items: VerifyItem[]): { mismatch: number; nodata: number } {
  return {
    mismatch: items.filter((i) => i.status === "mismatch").length,
    nodata: items.filter((i) => i.status === "nodata").length,
  };
}

/** 日本時間の「M/D HH:MM」。画面の他の時刻表示と同じく、日付は日本時間で出す。 */
export function formatVerifyTime(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 9 * 60 * 60 * 1000);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

export function problemLine(mismatch: number, nodata: number): string | null {
  const parts: string[] = [];
  if (mismatch > 0) parts.push(`不一致 ${mismatch}件`);
  if (nodata > 0) parts.push(`データなし ${nodata}件`);
  return parts.length ? parts.join("・") : null;
}

export function verifyBanner(file: VerifyFile | null, now: Date): { tone: "quiet" | "red"; lines: string[] } {
  if (!file) return { tone: "red", lines: ["照合結果を読めません"] };
  if (!file.checkedAt || file.items.length === 0) return { tone: "red", lines: ["照合結果がまだありません"] };
  const time = formatVerifyTime(file.checkedAt);
  const stale = isVerifyStale(file.checkedAt, now);
  const { mismatch, nodata } = verifyProblemCounts(file.items);
  const problem = problemLine(mismatch, nodata);
  const lines: string[] = [];
  if (stale) lines.push(`照合が26時間以上止まっています（${time} 時点）`);
  if (problem) lines.push(stale ? problem : `${problem}（${time} 時点）`);
  if (!lines.length) return { tone: "quiet", lines: [`照合 ${time} 時点`] };
  return { tone: "red", lines };
}
