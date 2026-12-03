import { planNpsCutover, type SheetCell } from "./npsCutover";

const MAX_ROWS = 20_000;
const SCOPED_RANGES = ["'回答'!A1:D20002", "'回答'!H1:H20002"];

class PrivateNpsError extends Error {
  constructor(readonly kind: "configuration" | "access" | "unreachable" | "shape" | "limit") {
    super("Private NPS source: " + kind);
  }
}
type PrivateNpsInput = Omit<Parameters<typeof planNpsCutover>[0], "newRows"> & {
  spreadsheetId: string;
  // Acquire a short-lived server-side credential. Never supply browser credentials here.
  getAccessToken: () => Promise<string>;
  request?: typeof fetch;
};
const allowedCell = (v: unknown): v is SheetCell =>
  v === null || v === undefined || ["string", "number", "boolean"].includes(typeof v);

function values(value: unknown, maxCols: number) {
  if (!value || typeof value !== "object") throw new PrivateNpsError("shape");
  const r = value as { values?: unknown; majorDimension?: unknown };
  if (r.majorDimension !== "ROWS" || !Array.isArray(r.values) || !r.values.length) throw new PrivateNpsError("shape");
  if (r.values.length > MAX_ROWS + 1) throw new PrivateNpsError("limit");
  if (!r.values.every(row => Array.isArray(row) && row.length <= maxCols && row.every(allowedCell))) {
    throw new PrivateNpsError("shape");
  }
  return r.values as SheetCell[][];
}

function formUrl(id: string) {
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(id)) throw new PrivateNpsError("configuration");
  const url = new URL("https://sheets.googleapis.com/v4/spreadsheets/" + id + "/values:batchGet");
  for (const range of SCOPED_RANGES) url.searchParams.append("ranges", range);
  url.searchParams.set("majorDimension", "ROWS");
  url.searchParams.set("valueRenderOption", "FORMATTED_VALUE");
  return url;
}

async function readProjectedRows(input: PrivateNpsInput): Promise<SheetCell[][]> {
  const url = formUrl(input.spreadsheetId);
  let token: string;
  try { token = await input.getAccessToken(); } catch { throw new PrivateNpsError("access"); }
  if (!token || /[\r\n]/.test(token)) throw new PrivateNpsError("access");
  let response: Response;
  try {
    response = await (input.request ?? fetch)(url, {
      headers: { Authorization: "Bearer " + token, Accept: "application/json" },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch { throw new PrivateNpsError("unreachable"); }
  if (response.status === 401 || response.status === 403 || response.status === 404) throw new PrivateNpsError("access");
  if (!response.ok) throw new PrivateNpsError("unreachable");
  let body: unknown;
  try { body = await response.json(); } catch { throw new PrivateNpsError("shape"); }
  if (!body || typeof body !== "object") throw new PrivateNpsError("shape");
  const batch = body as { spreadsheetId?: unknown; valueRanges?: unknown };
  if (batch.spreadsheetId !== input.spreadsheetId || !Array.isArray(batch.valueRanges) || batch.valueRanges.length !== 2) {
    throw new PrivateNpsError("shape");
  }
  // The two ranges share both row origin and horizon. Google trims trailing empty
  // cells; reconstruct by index so a missing score cannot move to another response.
  const identity = values(batch.valueRanges[0], 4), scores = values(batch.valueRanges[1], 1);
  return Array.from({ length: Math.max(identity.length, scores.length) }, (_, i) => [
    identity[i]?.[0], identity[i]?.[1], identity[i]?.[2], identity[i]?.[3], scores[i]?.[0],
  ]);
}

function monthly(map: ReturnType<typeof planNpsCutover>["history"]) {
  const grouped = new Map<string, { count: number; balance: number }>();
  for (const [bucket, totals] of map) {
    const month = bucket.slice(0, 7);
    const row = grouped.get(month) ?? { count: 0, balance: 0 };
    row.count += totals.count;
    row.balance += totals.balance;
    grouped.set(month, row);
  }
  return Array.from(grouped).sort(([a],[b]) => a.localeCompare(b)).map(([month,v]) => ({
    month, responses: v.count, nps: Math.round(100 * v.balance / v.count),
  }));
}

/**
 * Server-side pilot only. Returns aggregates, never raw responses. Keep this
 * behind authenticated infrastructure; do not upload the output to public Pages.
 * On source failure the caller must preserve the previous dashboard snapshot.
 */
export async function checkPrivateNpsSource(input: PrivateNpsInput) {
  const newRows = await readProjectedRows(input);
  let plan: ReturnType<typeof planNpsCutover>;
  try { plan = planNpsCutover({ ...input, newRows }); } catch { throw new PrivateNpsError("shape"); }
  return {
    historyCount: plan.historyCount,
    excludedBeforeCutover: plan.beforeCutover,
    unverifiedRows: plan.pendingCount,
    blockers: plan.blockers,
    history: monthly(plan.history),
    combined: plan.combined ? monthly(plan.combined) : null,
  };
}
