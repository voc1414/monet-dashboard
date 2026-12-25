/**
 * 店舗別売上が何日分までの数字かを返すフック。決め方は lib/salesAsOf.ts。
 * 明細側の2つの表（sales_summary・daily_new）を読む。読めなければ「確認できません」になり、売上の表示は変わらない。
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { parseCSVLine, type SalonBoardMonthlyData, type SalonBoardSource } from "./useSalonBoardData";
import { useSalonBoardDailyNew } from "./useSalonBoardDailyNew";
import { normalizeSalonBoardStore } from "./useSalonBoardStylistData";
import { buildSalesDetail, jstNow, salesAsOf, type DetailMonth, type SalesAsOf } from "@/lib/salesAsOf";

const SUMMARY_URL =
  "https://docs.google.com/spreadsheets/d/1nR36MMsbtAT8f2ccYLBTZjZ4ESin9odmgWN2xP3oVSE/gviz/tq?tqx=out:csv&sheet=sales_summary&range=A:G&headers=1";

const integer = (s: string | undefined): number | null => {
  const t = (s ?? "").replace(/[,¥￥\s]/g, "");
  return /^-?\d+$/.test(t) ? Number(t) : null;
};

/** sales_summary（店舗,年月,純売上,…,客数,…）を読む。見出しがそろわなければ空 */
export function parseSalesSummaryCsv(text: string): DetailMonth[] {
  const lines = text.replace(/^\uFEFF/, "").split("\n").filter((l) => l.trim());
  if (lines.length < 2) return [];
  const header = parseCSVLine(lines[0]).map((h) => h.trim());
  const [store, month, sales, customers] = ["店舗", "年月", "純売上", "客数"].map((h) => header.indexOf(h));
  if (Math.min(store, month, sales, customers) < 0) return [];
  const out: DetailMonth[] = [];
  for (const line of lines.slice(1)) {
    const c = parseCSVLine(line);
    const m = /^(\d{4})[-/](\d{1,2})/.exec((c[month] ?? "").trim());
    const storeName = normalizeSalonBoardStore(c[store] ?? "");
    if (!m || !storeName) continue;
    out.push({
      storeName,
      yearMonth: `${m[1]}-${m[2].padStart(2, "0")}`,
      netSales: integer(c[sales]),
      customers: integer(c[customers]),
    });
  }
  return out;
}

let cached: Promise<DetailMonth[]> | null = null;
function fetchSummary(): Promise<DetailMonth[]> {
  cached ??= fetch(SUMMARY_URL)
    .then((r) => (r.ok ? r.text() : ""))
    .then(parseSalesSummaryCsv)
    .catch((err) => {
      console.warn("売上明細の月合計の取得に失敗:", err);
      return [];
    });
  return cached;
}

export function useSalesAsOf(official: SalonBoardMonthlyData[], source: SalonBoardSource | null) {
  const { data: daily, loading: dailyLoading } = useSalonBoardDailyNew();
  const [summary, setSummary] = useState<DetailMonth[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchSummary().then((rows) => {
      if (!cancelled) setSummary(rows);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const loading = dailyLoading || summary === null;
  const detail = useMemo(() => {
    if (loading || !summary) return null;
    const days = daily.map((d) => ({ store: normalizeSalonBoardStore(d.store), date: d.date, customers: d.customers }));
    return buildSalesDetail(summary, days, jstNow(new Date()).today);
  }, [loading, summary, daily]);

  /** 読み込み中と、その期間に数字が無い院は null */
  const getAsOf = useCallback(
    (store: string, months?: string[]): SalesAsOf | null => {
      if (loading) return null;
      const result = salesAsOf({ store, months, official, detail, now: new Date() });
      // store_official が読めず担当者別の合算で代用しているときは、比べる相手にならない
      return result && source !== "store_official" ? { status: "unknown" } : result;
    },
    [loading, official, source, detail],
  );

  return { getAsOf };
}
