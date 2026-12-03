/**
 * Design: monet Brand Identity — 水彩ブルー × コンクリートモダン
 * Page: monet Meta広告 ダッシュボード（GAS Webアプリ版を忠実移植）
 * データソース: スプレッドシート 1z5JU…（monet / lmessage / adset_meta）→ useAdsData
 *   集計・KPI・前期比・警告しきい値・LINE登録結合は webapp.gs と同一ロジック。
 *   集計値のみ・PIIなし・FC非ログインで閲覧可（gviz匿名読み）。
 */
import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Megaphone, Loader2, AlertTriangle, Calendar, ChevronRight } from "lucide-react";
import { Select as UiSelect, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import DashboardLayout from "@/components/DashboardLayout";
import { lineSnapshotGaps } from "@/lib/lineSnapshotGaps";
import { jstToday } from "@/lib/lineDropWarning";
import { useAdsData, getDashboardData, normalizeRegion, missingDatesInSpan, formatLineWindowNote, lineRegistrationTotal, kyujinOtherSummary, kyujinOtherTotal, ADS_PERIOD_OPTIONS, DEFAULT_ADS_PERIOD } from "@/hooks/useAdsData";
import type { Bucket, StoreRow, RegionRow, NamedRow, KyujinOtherLine } from "@/hooks/useAdsData";
import { useSalonBoardStylistData, normalizeSalonBoardStore } from "@/hooks/useSalonBoardStylistData";
import { useSalonBoardDailyNew } from "@/hooks/useSalonBoardDailyNew";
import { useStoreNewSales } from "@/hooks/useStoreNewSales";
import { hpbStartMonth, proratedMonthlyAmounts, proratedMonthlyFee } from "@/lib/storeOpening";
import { newVisitCoverage, type NewVisitCoverage } from "@/lib/newVisitCoverage";
import { CURRENT_ADS_DIAGNOSIS } from "@/data/adsDiagnosis";
import {
  beforeOpening,
  BEFORE_OPENING_LABEL,
  diagnosisSlots,
  formatCount,
  formatYen,
  PENDING_LABEL,
  storeMetricTexts,
} from "@/lib/metricGap";

// ===== 表示ヘルパ（webapp.gs と同じ式）=====
const yen = (n: number) => "¥" + Math.round(n).toLocaleString();

/** 見た目は変えない。照合が読む属性だけを足す。 */
function verifyMark(id: string, slot: string, value: string) {
  return {
    "data-testid": "verify-metric",
    "data-verify-id": id,
    "data-verify-slot": slot,
    "data-verify-value": value,
  };
}

function acSignature(rows: { shukyaku: Bucket; kyujin: Bucket }[]): string {
  const part = (key: "shukyaku" | "kyujin") =>
    rows
      .filter((row) => row[key].spend > 0 || row[key].lead > 0)
      .map((row) => `${row[key].spend},${row[key].lead}`)
      .sort()
      .join(";");
  return `${part("shukyaku")}|${part("kyujin")}`;
}
const numf = (n: number) => Math.round(n).toLocaleString();
const pct = (n: number) => n.toFixed(2) + "%";
const fr = (n: number) => n.toFixed(2);
const cpl = (s: number, l: number) => (l > 0 ? Math.round(s / l) : 0);
const ctr = (c: number, i: number) => (i > 0 ? +((c / i) * 100).toFixed(2) : 0);
const cpc = (s: number, c: number) => (c > 0 ? Math.round(s / c) : 0);
const freqAvg = (fw: number, i: number) => (i > 0 ? +(fw / i).toFixed(2) : 0);

type TypeKey = "shukyaku" | "kyujin";
const isCplBad = (v: number, t: TypeKey) =>
  v > 0 && (t === "shukyaku" ? v > 350 : v > 3000);
const isCtrBad = (v: number, t: TypeKey) =>
  v > 0 && (t === "shukyaku" ? v < 3 : v < 2);

function popLabel(v: number | null, t: "lead" | "spend") {
  if (v === null) return { text: "— 前期比", cls: "text-muted-foreground" };
  const arrow = v >= 0 ? "▲" : "▼";
  // リード: 増=良(緑) / 消化額: 増=注意(赤)
  const good = v > 0 ? t !== "spend" : t === "spend";
  const cls = v === 0 ? "text-muted-foreground" : good ? "text-emerald-600" : "text-red-500";
  return { text: `${arrow} ${Math.abs(v)}% 前期比`, cls };
}

// LINE登録 店舗マッチ（injectLineColumns / lookupFn を移植）
const PREFIX_RE = /^(大阪|広島|福岡|兵庫|岡山|京都|東京|北海道|帯広|神戸|名古屋|横浜)/;
function lookupStoreLine(name: string, byStore: Record<string, number>): number | null {
  const cands: { k: string; place: string }[] = [];
  for (const k in byStore) cands.push({ k, place: k.replace(PREFIX_RE, "") });
  cands.sort((a, b) => b.place.length - a.place.length);
  for (const c of cands) if (name.indexOf(c.place) >= 0) return byStore[c.k];
  return null;
}
function lookupRegionLine(name: string, byRegion: Record<string, number>): number | null {
  if (byRegion[name] != null) return byRegion[name];
  for (const k in byRegion) {
    if (k.length >= name.length && k.substr(k.length - name.length) === name) return byRegion[k];
    if (name.length >= k.length && name.substr(name.length - k.length) === k) return byRegion[k];
  }
  return null;
}

// 新規来店数（サロンボード）店舗名の名寄せ：/ads「堀江2nd院」とサロンボード「堀江院2nd」を
// "院"・空白を除いた共通キーで一致させる（福島院→福島 / 堀江2nd院→堀江2nd 等）。
// サロンボードは店によって正式名称（例「モネ-monet- 白髪染めと髪質改善のサロン　岡山下伊福院」）で来るので、
// 先に短縮名へ畳んでから照合する。
const canonicalStore = (name: string) =>
  normalizeSalonBoardStore(name || "").replace(/院/g, "").replace(/[\s　]/g, "");

// HPB（ホットペッパービューティー）掲載費: 全店一律の月額。CPA/ROASの分母に集客広告費と合算する（林 確定仕様 2026-07-05）
const HPB_MONTHLY_FEE = 55000;

// HPB掲載の開始月（YYYY-MM）。ここに載っていない店は最初から掲載しているものとして扱う。
// 開店前の新店は掲載費が発生しないので、開始月より前の月には HPB費用 を計上しない
// （計上すると合計の CPA が悪化し ROAS が下がって見える）。
// 店舗名は Notion「DB_monet店舗一覧」に合わせる（岡山エリアの店は「下伊福院」）。
// 林さん確認 2026-08-19: 下伊福院は2026-08から、岡本院は2026-09から。
const HPB_START_MONTH: Record<string, string> = {
  "下伊福院": "2026-08",
  "岡本院": "2026-09",
};

// 選択期間(since〜until)が重なる年月("YYYY-MM")の一覧。
function monthsBetween(since: string, until: string): string[] {
  const out: string[] = [];
  const sp = since.split("-").map(Number);
  const up = until.split("-").map(Number);
  if (sp.length < 2 || up.length < 2) return out;
  let y = sp[0],
    m = sp[1];
  const uy = up[0],
    um = up[1];
  while (y < uy || (y === uy && m <= um)) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
    if (out.length > 400) break;
  }
  return out;
}

// ===== 小物コンポーネント =====
function KpiCard({
  label,
  value,
  sub,
  subCls,
  subTestId,
}: {
  label: string;
  value: string;
  sub: string;
  subCls?: string;
  subTestId?: string;
}) {
  return (
    <div className="rounded-2xl border border-border/60 bg-white/70 p-4 shadow-sm">
      <div className="text-xs text-muted-foreground mb-1">{label}</div>
      <div className="text-2xl font-bold text-foreground tabular-nums">{value}</div>
      <div data-testid={subTestId} className={`text-[11px] mt-1 ${subCls || "text-muted-foreground"}`}>{sub}</div>
    </div>
  );
}

function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <span className="font-medium">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-lg border border-border/60 bg-white/80 px-2.5 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

const NB = (v: number) => (v > 0 ? numf(v) : "—");
const YB = (v: number) => (v > 0 ? yen(v) : "—");

function PendingCell({ text, note }: { text: string; note: string | null }) {
  if (text !== PENDING_LABEL) return <>{text}</>;
  return (
    <span title={note ?? undefined} aria-label={note ? `${PENDING_LABEL}。${note}` : PENDING_LABEL}>
      {PENDING_LABEL}
    </span>
  );
}

// 店舗別/エリア別テーブル（集客=店舗別+LINE列 / 求人=エリア別）
function MetricTable({
  typeKey,
  rows,
  title,
  badge,
  byStore,
  byRegion,
  newByStore,
  newSalesByStore,
  hpbCostOf,
  newVisitNoteOf,
  periodUntil,
  firstColLabel,
  lineSpendOf,
}: {
  typeKey: TypeKey;
  rows: { name: string; kubun?: string; bucket: Bucket }[];
  title: string;
  badge: string;
  byStore?: Record<string, number>;
  byRegion?: Record<string, number>;
  newByStore?: Record<string, number>;
  newSalesByStore?: Record<string, number>;
  /** HPB費用を店舗名から返す（掲載開始月より前の月は計上しない）。集客の店舗別テーブルのみ。CPA/ROASの分母に加算 */
  hpbCostOf?: (storeName: string) => number;
  /** 系列が選択期間の途中から始まる店の注記。行の無い日を0件と数える店は null */
  newVisitNoteOf?: (storeName: string) => string | null;
  /** 新規来店が無い店の注記（開店前・春日の11/9など）に使う期間の終了日 */
  periodUntil?: string;
  firstColLabel?: string;
  /** LINE登録単価の分子。端の行が無いとき、LINEと同じ実期間の消化額 */
  lineSpendOf?: (name: string) => number;
}) {
  const showLine = typeKey === "shukyaku" ? !!byStore : !!byRegion;
  const showNew = !!newByStore;
  const newOf = (name: string): number | null =>
    newByStore ? (newByStore[canonicalStore(name)] ?? null) : null;
  const salesOf = (name: string): number | null =>
    newSalesByStore ? (newSalesByStore[canonicalStore(name)] ?? null) : null;
  const showCpaRoas = showNew; // 集客（新規来店がある）時のみ CPA / ROAS を表示
  const showHpb = hpbCostOf != null;
  const hpbOf = (name: string) => (hpbCostOf ? hpbCostOf(name) : 0);
  // 合計
  const tot = rows.reduce(
    (a, r) => {
      a.lead += r.bucket.lead;
      a.spend += r.bucket.spend;
      a.impr += r.bucket.impr;
      a.click += r.bucket.click;
      a.freqWeighted += r.bucket.freqWeighted;
      a.dailyBudget += r.bucket.dailyBudget || 0;
      a.line += (showLine ? (typeKey === "shukyaku" ? lookupStoreLine(r.name, byStore!) : lookupRegionLine(r.name, byRegion!)) || 0 : 0);
      a.newc += (showNew ? newOf(r.name) || 0 : 0);
      a.newSales += (showCpaRoas ? salesOf(r.name) || 0 : 0);
      return a;
    },
    { lead: 0, spend: 0, impr: 0, click: 0, freqWeighted: 0, dailyBudget: 0, line: 0, newc: 0, newSales: 0 }
  );
  const totCpl = cpl(tot.spend, tot.lead);
  const totCtr = ctr(tot.click, tot.impr);
  const totHpb = rows.reduce((a, r) => a + hpbOf(r.name), 0); // 店舗ごとに掲載開始月を見て合算
  const totLineSpend = lineSpendOf ? rows.reduce((sum, r) => sum + lineSpendOf(r.name), 0) : tot.spend;
  const totLineUnit = storeMetricTexts({
    name: "合計",
    spend: tot.spend,
    lineSpend: lineSpendOf ? totLineSpend : undefined,
    line: tot.line,
    newVisits: 0,
    periodUntil: periodUntil ?? "",
  }).lineUnit;
  const newVisitsKnown = rows.some((row) => newOf(row.name) != null);

  const firstCol = firstColLabel || (typeKey === "shukyaku" ? "店舗" : "エリア");
  const openRows = rows.filter((row) => !beforeOpening(row.name, periodUntil ?? ""));
  const earlyRows = rows.filter((row) => beforeOpening(row.name, periodUntil ?? ""));
  const ordered = [...openRows, ...earlyRows];
  return (
    <div className="rounded-2xl border border-border/60 bg-white/70 shadow-sm overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-3 border-b border-border/50">
        <span
          className={`text-[11px] font-bold px-2 py-0.5 rounded ${
            typeKey === "shukyaku" ? "bg-blue-100 text-blue-700" : "bg-purple-100 text-purple-700"
          }`}
        >
          {badge}
        </span>
        <span className="text-sm font-bold text-foreground">{title}</span>
        <span className="text-[11px] text-muted-foreground ml-auto">{rows.length}件</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs whitespace-nowrap">
          <thead>
            <tr className="text-muted-foreground border-b border-border/50">
              <th className="text-left font-medium px-3 py-2">{firstCol}</th>
              <th className="text-right font-medium px-3 py-2">1日予算</th>
              <th className="text-right font-medium px-3 py-2">消化額</th>
              {showHpb && <th className="text-right font-medium px-3 py-2">HPB費用</th>}
              {showLine && <th className="text-right font-medium px-3 py-2">LINE登録</th>}
              {showLine && <th className="text-right font-medium px-3 py-2">LINE単価</th>}
              <th className="text-right font-medium px-3 py-2">リード</th>
              {showNew && <th className="text-right font-medium px-3 py-2">新規数</th>}
              {showCpaRoas && <th className="text-right font-medium px-3 py-2">CPA</th>}
              {showCpaRoas && <th className="text-right font-medium px-3 py-2">ROAS</th>}
              <th className="text-right font-medium px-3 py-2">CPL</th>
              <th className="text-right font-medium px-3 py-2">CTR</th>
              <th className="text-right font-medium px-3 py-2">CPC</th>
              <th className="text-right font-medium px-3 py-2" title="日ごとのフリークエンシーの平均（期間全体の値ではない）">フリーク(日平均)</th>
            </tr>
          </thead>
          <tbody>
            {ordered.map((r, index) => {
              const b = r.bucket;
              const slot = String(index + 1).padStart(2, "0");
              const col = (shukyakuId: string, kyujinId: string) => (typeKey === "shukyaku" ? shukyakuId : kyujinId);
              const early = beforeOpening(r.name, periodUntil ?? "");
              const cplV = cpl(b.spend, b.lead);
              const ctrV = ctr(b.click, b.impr);
              const budgetText = b.dailyBudget && b.dailyBudget > 0 ? yen(b.dailyBudget) : "—";
              const leadText = NB(b.lead);
              const cpcText = YB(cpc(b.spend, b.click));
              const freqText = b.impr > 0 ? fr(freqAvg(b.freqWeighted, b.impr)) : "—";
              const cplText = cplV > 0 ? yen(cplV) : "—";
              const ctrText = ctrV > 0 ? pct(ctrV) : "—";
              const hpbText = yen(hpbOf(r.name));
              const nv = newOf(r.name);
              const hpb = hpbOf(r.name);
              const cpaText = nv && nv > 0 && b.spend + hpb > 0 ? yen(Math.round((b.spend + hpb) / nv)) : "—";
              const ns = salesOf(r.name);
              const roasText = ns != null && b.spend + hpb > 0 ? `${Math.round((ns / (b.spend + hpb)) * 100)}%` : "—";
              const line = showLine
                ? (typeKey === "shukyaku" ? lookupStoreLine(r.name, byStore!) : lookupRegionLine(r.name, byRegion!))
                : null;
              const metrics = storeMetricTexts({
                name: r.name,
                spend: b.spend,
                lineSpend: lineSpendOf ? lineSpendOf(r.name) : undefined,
                line: showLine ? line : 0,
                newVisits: showNew ? newOf(r.name) : 0,
                periodUntil: periodUntil ?? "",
                beforeOpening: early,
              });
              const startNote = newVisitNoteOf?.(r.name) ?? null;
              return (
                <tr key={r.name} className={`border-b border-border/30 ${early ? "text-muted-foreground" : ""}`}>
                  <td className="text-left px-3 py-2 font-medium text-foreground">
                    {r.kubun && (
                      <span
                        className={`mr-1.5 text-[10px] px-1 py-0.5 rounded ${
                          r.kubun === "直営" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"
                        }`}
                      >
                        {r.kubun}
                      </span>
                    )}
                    {r.name}
                    {early && (
                      <span className="ml-1.5 text-[10px] font-medium text-muted-foreground">{BEFORE_OPENING_LABEL}</span>
                    )}
                    {startNote && metrics.newVisits.text !== PENDING_LABEL && (
                      <span className="mt-0.5 block max-w-[16rem] text-[10px] font-normal leading-snug text-muted-foreground whitespace-normal">
                        {startNote}
                      </span>
                    )}
                  </td>
                  <td className="text-right px-3 py-2 tabular-nums" {...verifyMark(col("A1", "AK1"), slot, budgetText)}>{budgetText}</td>
                  <td className="text-right px-3 py-2 tabular-nums" {...verifyMark(col("A2", "AK2"), slot, metrics.spend.text)}>{metrics.spend.text === PENDING_LABEL ? <PendingCell text={metrics.spend.text} note={metrics.spend.note} /> : metrics.spend.text}</td>
                  {showHpb && (
                    <td className="text-right px-3 py-2 tabular-nums" {...verifyMark("A3", slot, hpbText)}>{hpbText}</td>
                  )}
                  {showLine && <td className="text-right px-3 py-2 tabular-nums" {...verifyMark(col("A4", "AK3"), slot, metrics.line.text)}><PendingCell text={metrics.line.text} note={metrics.line.note} /></td>}
                  {showLine && <td className="text-right px-3 py-2 tabular-nums" {...verifyMark(col("A5", "AK4"), slot, metrics.lineUnit.text)}><PendingCell text={metrics.lineUnit.text} note={metrics.lineUnit.note} /></td>}
                  <td className="text-right px-3 py-2 tabular-nums" {...verifyMark(col("A6", "AK5"), slot, leadText)}>{leadText}</td>
                  {showNew && (
                    <td className="text-right px-3 py-2 tabular-nums font-medium text-foreground" {...verifyMark("A7", slot, metrics.newVisits.text)}>
                      {metrics.newVisits.text === PENDING_LABEL
                        ? <PendingCell text={metrics.newVisits.text} note={metrics.newVisits.note} />
                        : metrics.newVisits.text}
                    </td>
                  )}
                  {showCpaRoas && (
                    <td className="text-right px-3 py-2 tabular-nums font-semibold text-foreground" {...verifyMark("A8", slot, cpaText)}>
                      {cpaText}
                    </td>
                  )}
                  {showCpaRoas && (
                    <td className="text-right px-3 py-2 tabular-nums font-semibold text-foreground" {...verifyMark("A9", slot, roasText)}>
                      {roasText}
                    </td>
                  )}
                  <td className={`text-right px-3 py-2 tabular-nums font-semibold ${isCplBad(cplV, typeKey) ? "text-red-600 bg-red-50" : ""}`} {...verifyMark(col("A10", "AK6"), slot, cplText)}>
                    {cplText}
                  </td>
                  <td className={`text-right px-3 py-2 tabular-nums ${isCtrBad(ctrV, typeKey) ? "text-red-600 bg-red-50" : ""}`} {...verifyMark(col("A11", "AK7"), slot, ctrText)}>
                    {ctrText}
                  </td>
                  <td className="text-right px-3 py-2 tabular-nums" {...verifyMark(col("A12", "AK8"), slot, cpcText)}>{cpcText}</td>
                  <td className="text-right px-3 py-2 tabular-nums" {...verifyMark(col("A13", "AK9"), slot, freqText)}>{freqText}</td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={8 + (showLine ? 2 : 0) + (showNew ? 1 : 0) + (showHpb ? 1 : 0) + (showCpaRoas ? 2 : 0)} className="text-center px-3 py-6 text-muted-foreground">
                  該当データがありません
                </td>
              </tr>
            )}
          </tbody>
          {rows.length > 0 && (
            <tfoot>
              <tr className="border-t-2 border-border/60 font-bold bg-muted/30">
                <td className="text-left px-3 py-2">合計</td>
                <td className="text-right px-3 py-2 tabular-nums" {...verifyMark(typeKey === "shukyaku" ? "A1" : "AK1", "00", tot.dailyBudget > 0 ? yen(tot.dailyBudget) : "—")}>{tot.dailyBudget > 0 ? yen(tot.dailyBudget) : "—"}</td>
                <td className="text-right px-3 py-2 tabular-nums" {...verifyMark(typeKey === "shukyaku" ? "A2" : "AK2", "00", formatYen(tot.spend).text)}>{formatYen(tot.spend).text}</td>
                {showHpb && <td className="text-right px-3 py-2 tabular-nums" {...verifyMark("A3", "00", yen(totHpb))}>{yen(totHpb)}</td>}
                {showLine && <td className="text-right px-3 py-2 tabular-nums" {...verifyMark(typeKey === "shukyaku" ? "A4" : "AK3", "00", formatCount(tot.line).text)}>{formatCount(tot.line).text}</td>}
                {showLine && (
                  <td className="text-right px-3 py-2 tabular-nums" {...verifyMark(typeKey === "shukyaku" ? "A5" : "AK4", "00", totLineUnit.text)}>
                    <PendingCell text={totLineUnit.text} note={totLineUnit.note} />
                  </td>
                )}
                <td className="text-right px-3 py-2 tabular-nums" {...verifyMark(typeKey === "shukyaku" ? "A6" : "AK5", "00", NB(tot.lead))}>{NB(tot.lead)}</td>
                {showNew && (
                  <td className="text-right px-3 py-2 tabular-nums" {...verifyMark("A7", "00", newVisitsKnown ? formatCount(tot.newc).text : PENDING_LABEL)}>
                    {newVisitsKnown ? formatCount(tot.newc).text : PENDING_LABEL}
                  </td>
                )}
                {showCpaRoas && <td className="text-right px-3 py-2 tabular-nums" {...verifyMark("A8", "00", tot.newc > 0 && tot.spend + totHpb > 0 ? yen(Math.round((tot.spend + totHpb) / tot.newc)) : "—")}>{tot.newc > 0 && tot.spend + totHpb > 0 ? yen(Math.round((tot.spend + totHpb) / tot.newc)) : "—"}</td>}
                {showCpaRoas && <td className="text-right px-3 py-2 tabular-nums" {...verifyMark("A9", "00", tot.spend + totHpb > 0 ? `${Math.round((tot.newSales / (tot.spend + totHpb)) * 100)}%` : "—")}>{tot.spend + totHpb > 0 ? `${Math.round((tot.newSales / (tot.spend + totHpb)) * 100)}%` : "—"}</td>}
                <td className="text-right px-3 py-2 tabular-nums" {...verifyMark(typeKey === "shukyaku" ? "A10" : "AK6", "00", totCpl > 0 ? yen(totCpl) : "—")}>{totCpl > 0 ? yen(totCpl) : "—"}</td>
                <td className="text-right px-3 py-2 tabular-nums" {...verifyMark(typeKey === "shukyaku" ? "A11" : "AK7", "00", totCtr > 0 ? pct(totCtr) : "—")}>{totCtr > 0 ? pct(totCtr) : "—"}</td>
                <td className="text-right px-3 py-2 tabular-nums" {...verifyMark(typeKey === "shukyaku" ? "A12" : "AK8", "00", YB(cpc(tot.spend, tot.click)))}>{YB(cpc(tot.spend, tot.click))}</td>
                <td className="text-right px-3 py-2 tabular-nums" {...verifyMark(typeKey === "shukyaku" ? "A13" : "AK9", "00", tot.impr > 0 ? fr(freqAvg(tot.freqWeighted, tot.impr)) : "—")}>{tot.impr > 0 ? fr(freqAvg(tot.freqWeighted, tot.impr)) : "—"}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}

function AdsPendingNote({ gaps }: { gaps: string[] }) {
  const slots = CURRENT_ADS_DIAGNOSIS.stores.map((store) => {
    if (beforeOpening(store.name, parseDiagnosisUntil())) {
      return `${store.name}：${BEFORE_OPENING_LABEL}`;
    }
    const shown = diagnosisSlots(store);
    return `${store.name}：${shown.text}`;
  });
  const title = gaps.length > 0 ? `確認中 ${gaps.length}・空き枠` : "空き枠";
  return (
    <details className="group mt-2" data-testid="ads-pending">
      <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded border border-border bg-muted/40 px-1.5 py-0.5 text-xs font-semibold text-muted-foreground [&::-webkit-details-marker]:hidden">
        <ChevronRight className="h-3 w-3 transition-transform group-open:rotate-90" aria-hidden />
        {title}
      </summary>
      <div className="mt-1 max-w-full space-y-2 pl-4 text-xs text-foreground/80 [word-break:auto-phrase] [text-wrap:pretty]">
        {gaps.length > 0 && (
          <ul className="space-y-0.5">
            {gaps.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        )}
        <p>空き枠は広告の取得データには無い。診断の固定値（{CURRENT_ADS_DIAGNOSIS.periodSlots}）</p>
        <ul className="space-y-0.5">
          {slots.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </div>
    </details>
  );
}

function parseDiagnosisUntil(): string {
  return CURRENT_ADS_DIAGNOSIS.periodAds.match(/\d{4}-\d{2}-\d{2}/g)?.[1] ?? "";
}

/**
 * 求人のエリアなし流入。最初の行は人数の要約だけ。
 * タグごとの内訳はタップで開く。0人のときは何も出さない（緑の帯は出さない）。
 * 要対応の帯にはしない。エリアに属さない流入を、合計とは別に見せるだけ。
 */
function KyujinOtherNote({ lines }: { lines: KyujinOtherLine[] }) {
  const summary = kyujinOtherSummary(lines);
  if (!summary) return null;
  const shown = lines.filter((line) => line.count > 0);
  return (
    <details className="group rounded-xl border border-border/50 bg-white/70 px-4 text-sm" data-testid="kyujin-other">
      <summary className="flex min-h-[44px] cursor-pointer list-none flex-wrap items-center gap-x-2 gap-y-0.5 py-2 font-medium text-foreground [&::-webkit-details-marker]:hidden">
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" aria-hidden />
        <span>求人 {summary}</span>
        <span className="text-xs font-normal text-muted-foreground">合計には含めていません</span>
      </summary>
      <div className="pb-3 pl-5 text-xs text-foreground/80">
        <ul className="space-y-0.5">
          {shown.map((line) => (
            <li key={`${line.tagId}:${line.tagName}`}>
              {(line.tagName || "").trim() || (line.tagId ? `タグ ${line.tagId}` : "（名前なし）")} {numf(line.count)}人
            </li>
          ))}
        </ul>
        <p className="mt-2 text-muted-foreground [word-break:auto-phrase] [text-wrap:pretty]">
          同じ人にエリアの流入タグも付いていることがあるため、求人のエリア合計・LINE登録の合計・単価・登録率には足していません。
        </p>
      </div>
    </details>
  );
}


// キャンペーン別/広告セット別テーブル（LINE列なし）
function NonStoreTable({ typeKey, rows, title, badge, labelCol }: { typeKey: TypeKey; rows: NamedRow[]; title: string; badge: string; labelCol: string }) {
  const filtered = rows.filter((r) => r[typeKey].spend > 0 || r[typeKey].lead > 0);
  const metricRows = filtered.map((r) => ({ name: r.name, bucket: r[typeKey] }));
  return <MetricTable typeKey={typeKey} rows={metricRows} title={title} badge={badge} firstColLabel={labelCol} />;
}

export default function Ads() {
  const { raw, loading, error } = useAdsData();
  const { data: sbData } = useSalonBoardStylistData();
  const { data: dailyNew } = useSalonBoardDailyNew();
  const { data: newSalesData } = useStoreNewSales();
  const [period, setPeriod] = useState(DEFAULT_ADS_PERIOD);
  const [type, setType] = useState<"all" | "shukyaku" | "kyujin">("all");
  const [kubun, setKubun] = useState<"all" | "chokuei" | "fc">("all");
  const [region, setRegion] = useState("all");
  const [store, setStore] = useState("all");
  const [view, setView] = useState<"store" | "campaign" | "adset">("store");

  const D = useMemo(() => (raw ? getDashboardData(raw, period) : null), [raw, period]);

  const reset = () => {
    setPeriod(DEFAULT_ADS_PERIOD);
    setType("all");
    setKubun("all");
    setRegion("all");
    setStore("all");
    setView("store");
  };

  // KPI（種別フィルタのみ反映、webapp.gs refreshKPI と同一）
  const kpi = useMemo(() => {
    if (!D) return null;
    let lead = 0, spend = 0, impr = 0, click = 0, freqW = 0, prevLead = 0, prevSpend = 0;
    if (type === "all" || type === "shukyaku") {
      lead += D.cur.shukyaku.lead; spend += D.cur.shukyaku.spend; impr += D.cur.shukyaku.impr; click += D.cur.shukyaku.click; freqW += D.cur.shukyaku.freqWeighted; prevLead += D.prev.shukyaku.lead; prevSpend += D.prev.shukyaku.spend;
    }
    if (type === "all" || type === "kyujin") {
      lead += D.cur.kyujin.lead; spend += D.cur.kyujin.spend; impr += D.cur.kyujin.impr; click += D.cur.kyujin.click; freqW += D.cur.kyujin.freqWeighted; prevLead += D.prev.kyujin.lead; prevSpend += D.prev.kyujin.spend;
    }
    // 求人の「その他（エリアなし）」は合計・単価・登録率の分子に入れない
    const lineTot = lineRegistrationTotal(D.lmessage);
    // 登録単価の消化額は、LINE登録と同じ実期間（端がずれたときだけ選択期間と違う）
    let lineSpend = 0;
    if (type === "all" || type === "shukyaku") lineSpend += D.lineAligned.shukyaku.spend;
    if (type === "all" || type === "kyujin") lineSpend += D.lineAligned.kyujin.spend;
    return {
      lead, spend, lineSpend,
      cplV: cpl(spend, lead), cpcV: cpc(spend, click), ctrV: ctr(click, impr), freqV: freqAvg(freqW, impr),
      lineTot,
      leadPoP: prevLead > 0 ? Math.round((lead / prevLead - 1) * 100) : null,
      spendPoP: prevSpend > 0 ? Math.round((spend / prevSpend - 1) * 100) : null,
    };
  }, [D, type]);

  // 集客 店舗別行（区分/エリア/店舗フィルタ適用）
  const storeRows = useMemo(() => {
    if (!D) return [] as { name: string; kubun: string; bucket: Bucket }[];
    let src: StoreRow[] = [];
    if (kubun === "all" || kubun === "chokuei") src = src.concat(D.chokuei);
    if (kubun === "all" || kubun === "fc") src = src.concat(D.fc);
    return src
      .filter((r) => (store === "all" || r.name === store) && (region === "all" || normalizeRegion(r.region) === region))
      .map((r) => ({ name: r.name, kubun: r.kubun, bucket: r.shukyaku }));
  }, [D, kubun, store, region]);

  // 求人 エリア別行（エリアフィルタ適用）
  const regionRows = useMemo(() => {
    if (!D) return [] as { name: string; bucket: Bucket }[];
    return (D.kyujinByRegion as RegionRow[])
      .filter((r) => region === "all" || r.name === region)
      .map((r) => ({ name: r.name, bucket: r.kyujin }));
  }, [D, region]);

  // 新規来店数（サロンボード）。日次タブ daily_new があれば選択期間に「厳密一致」で合算（推奨）。
  // 未生成の間は月次 stylist_flat にフォールバック（選択期間に重なる月を合算＝該当月計）。
  const { newByStore, totalNew, newLabel, usingDaily, newVisitKnown, visitCoverage } = useMemo(() => {
    const map: Record<string, number> = {};
    let total = 0;
    const noCoverage: NewVisitCoverage = { stale: null, startNotes: [], knownStores: [] };
    if (!D) return { newByStore: map, totalNew: 0, newLabel: "サロンボード", usingDaily: false, newVisitKnown: false, visitCoverage: noCoverage };
    const since = D.period.since;
    const until = D.period.until;
    // 日次（厳密）優先
    let dailyHit = false;
    for (const r of dailyNew) {
      if (r.date >= since && r.date <= until) {
        dailyHit = true;
        const key = canonicalStore(r.store);
        map[key] = (map[key] || 0) + r.newCount;
        total += r.newCount;
      }
    }
    if (dailyHit) {
      // 系列の開始から daily_new 全体の最新日までで行が無い日は来店ゼロ。
      // 期間内の行が1件も無い店も、その範囲が期間と重なれば 0 として確定する。
      // 要対応は、全体の最新日が選択期間の最終日より前のときだけ。問題が無いときは帯を出さない。
      const coverage = newVisitCoverage(
        dailyNew.map((r) => ({ store: normalizeSalonBoardStore(r.store), date: r.date })),
        since,
        until,
      );
      for (const store of coverage.knownStores) {
        const key = canonicalStore(store);
        if (map[key] == null) map[key] = 0;
      }
      return { newByStore: map, totalNew: total, newLabel: `サロンボード ${since}〜${until}`, usingDaily: true, newVisitKnown: true, visitCoverage: coverage };
    }
    // フォールバック: 月次（該当月計）
    const months = monthsBetween(since, until);
    const monthSet = new Set(months);
    let monthlyHit = false;
    for (const d of sbData) {
      if (!monthSet.has(d.yearMonth)) continue;
      monthlyHit = true;
      const key = canonicalStore(d.storeName);
      map[key] = (map[key] || 0) + d.newCustomers;
      total += d.newCustomers;
    }
    const label =
      months.length === 1
        ? `サロンボード ${months[0]}（月次）`
        : months.length > 1
        ? `サロンボード ${months[0]}〜${months[months.length - 1]}計（月次）`
        : "サロンボード";
    return { newByStore: map, totalNew: total, newLabel: label, usingDaily: false, newVisitKnown: monthlyHit, visitCoverage: noCoverage };
  }, [D, dailyNew, sbData]);

  // 系列が期間の途中から始まる店だけ、店名の下へ控えめな注記。月次フォールバック中は出さない。
  const newVisitNoteOf = useMemo(() => {
    const by = new Map(visitCoverage.startNotes.map((n) => [canonicalStore(n.store), n.message]));
    return (name: string) => by.get(canonicalStore(name)) ?? null;
  }, [visitCoverage]);

  const storeGapLines = useMemo(() => {
    if (!D) return [] as string[];
    return storeRows.flatMap((row) => {
      const line = lookupStoreLine(row.name, D.lmessage.byStoreShort);
      if (beforeOpening(row.name, D.period.until)) return [];
      const visits = newByStore[canonicalStore(row.name)];
      return storeMetricTexts({
        name: row.name,
        spend: row.bucket.spend,
        line,
        newVisits: visits ?? null,
        periodUntil: D.period.until,
      }).gaps.map((gap) => `${gap.store}の${gap.metric}：${PENDING_LABEL}（${gap.note}）`);
    });
  }, [D, storeRows, newByStore]);

  // 新規売上（サロンボード明細 store_newsales）を店舗別・月別に集め、HPB費用と同じ日数按分で合計する（ROASの分子）。
  // 暦の1か月を選んだときは月次の金額そのまま。月をまたぐ「過去30日」は、各月の値をその月に入る日数で割る。
  const newSalesByStore = useMemo(() => {
    const map: Record<string, number> = {};
    if (!D) return map;
    const byKey = new Map<string, Record<string, number>>();
    for (const r of newSalesData) {
      const key = canonicalStore(r.storeName);
      const months = byKey.get(key) ?? {};
      months[r.yearMonth] = (months[r.yearMonth] || 0) + r.newSales;
      byKey.set(key, months);
    }
    for (const [key, months] of byKey) {
      const v = proratedMonthlyAmounts(months, D.period.since, D.period.until);
      if (v > 0) map[key] = v;
    }
    return map;
  }, [D, newSalesData]);

  // HPB費用: 月額¥55,000 を選択期間の日数で按分し、「その店が掲載している月」だけ足す（2026-11-28）。
  // 暦の1か月を選べば月額ちょうど。月をまたぐ「過去30日」でも約1か月分になる（以前は2か月分を足していた）。
  // 開店前で未掲載の店は0になる（集客のCPA/ROAS分母に加算。求人は対象外）
  const hpbCostOf = useMemo(() => {
    if (!D) return () => 0;
    return (storeName: string) => {
      // 開始月は手書きの表 → 店舗マスタの開店日の順で決める。開店日未定の店は計上しない
      const start = hpbStartMonth(storeName, HPB_START_MONTH, canonicalStore);
      if (start === null) return 0;
      return proratedMonthlyFee(HPB_MONTHLY_FEE, D.period.since, D.period.until, start);
    };
  }, [D]);

  // データ鮮度: スプシに入っている日次データの最新日付。同期(SyncWith)停止の検知用。
  // 健全時は「昨日〜一昨日」まで入る（日次同期＋Metaのレポート遅延1日）ため、3日以上で警告。
  const latestDataDate = useMemo(() => {
    if (!raw?.monet?.length) return null;
    let max = "";
    for (const r of raw.monet) if (r.date && r.date > max) max = r.date;
    return max || null;
  }, [raw]);
  const dataLagDays = useMemo(() => {
    if (!latestDataDate) return null;
    const t = new Date(`${latestDataDate}T00:00:00`).getTime();
    if (Number.isNaN(t)) return null;
    return Math.floor((Date.now() - t) / 86400000);
  }, [latestDataDate]);

  // 途中の日付の抜け: 最新日付だけ見ても、途中の日（例 2026-11-19）が丸ごと消えていると気づけない。
  // 選択期間のうち「シートに最初の日〜最新日」の範囲で、1行も無い日を挙げる（monet / lmessage 別）。
  const missingDates = useMemo(() => {
    if (!raw || !D) return { monet: [] as string[], lmessage: [] as string[] };
    return {
      monet: missingDatesInSpan(raw.monet.map((r) => r.date), D.period.since, D.period.until),
      lmessage: missingDatesInSpan(raw.lmessage.map((r) => r.date), D.period.since, D.period.until),
    };
  }, [raw, D]);
  // 合計がずれるのは端（開始前日・終了日）の欠損だけ。途中の欠けは詳しい欄へ。
  const partialLineGaps = useMemo(() => raw && D
    ? lineSnapshotGaps(raw.lmessage, D.period.since, D.period.until, jstToday()) : [], [raw, D]);
  const lineEdges = D?.lmessage.window.missingEdges ?? [];
  const lineMiddle = missingDates.lmessage.filter((d) => !lineEdges.includes(d));
  const lineWindowNote = D ? formatLineWindowNote(D.lmessage.window) : null;
  const fmtMissing = (ds: string[]) =>
    ds.slice(0, 10).map((d) => d.slice(5).replace("-", "/")).join("・") + (ds.length > 10 ? ` ほか${ds.length - 10}日` : "");

  const showShukyaku = type === "all" || type === "shukyaku";
  const showKyujin = type === "all" || type === "kyujin";

  const chartData = useMemo(() => {
    if (!D) return [];
    return D.series.labels.map((d, i) => ({
      date: d.slice(5),
      集客: D.series.shukyaku[i],
      求人: D.series.kyujin[i],
    }));
  }, [D]);

  return (
    <DashboardLayout breadcrumbs={[{ label: "広告（Meta）" }]}>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
        <div className="flex items-center gap-2 mb-1">
          <Megaphone className="w-5 h-5 text-primary" />
          <h1 className="text-xl font-bold text-foreground">monet Meta広告 ダッシュボード</h1>
        </div>
        <div className="text-sm text-muted-foreground flex items-center flex-wrap gap-x-2 gap-y-1">
          <span {...verifyMark("AF3", "01", String(missingDates.monet.length))}>{D ? `${D.period.since} 〜 ${D.period.until}` : "—"}</span>
          <span {...verifyMark("AF3", "02", String(kyujinOtherTotal(D?.lmessage.kyujinOther ?? [])))} className="hidden" />
          {latestDataDate && (
            <span className="text-xs" {...verifyMark("AF1", "01", latestDataDate)}>データ: 〜{latestDataDate}</span>
          )}
          {dataLagDays != null && dataLagDays >= 3 && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 bg-red-50 border border-red-200 rounded px-1.5 py-0.5">
              <AlertTriangle className="w-3 h-3" />
              同期が{dataLagDays}日分遅れています（SyncWith要確認）
            </span>
          )}
          {missingDates.monet.length > 0 && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 bg-red-50 border border-red-200 rounded px-1.5 py-0.5">
              <AlertTriangle className="w-3 h-3" />
              広告データが抜けている日: {fmtMissing(missingDates.monet)}（この日の消化額・リードは0扱い）
            </span>
          )}
          {lineEdges.length > 0 && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded px-1.5 py-0.5">
              <AlertTriangle className="w-3 h-3" />
              LINE登録データが抜けている日: {fmtMissing(lineEdges)}
            </span>
          )}
          {partialLineGaps.length > 0 && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded px-1.5 py-0.5" data-testid="line-partial-snapshot-gap">
              <AlertTriangle className="w-3 h-3" />
              LINEの一部タグが未取得: {partialLineGaps.slice(0, 5).map((g) => `${g.date.slice(5).replace("-", "/")}（${g.missingTags}件）`).join("・")}
              {partialLineGaps.length > 5 && ` ほか${partialLineGaps.length - 5}日`}
            </span>
          )}
          {visitCoverage.stale && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded px-1.5 py-0.5" data-testid="new-visit-coverage">
              <AlertTriangle className="w-3 h-3" />
              {visitCoverage.stale.message}
            </span>
          )}
        </div>
        <AdsPendingNote gaps={storeGapLines} />
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Calendar className="w-4 h-4 text-muted-foreground" aria-hidden />
          <UiSelect value={period} onValueChange={setPeriod}>
            <SelectTrigger className="w-[140px] bg-white text-sm" aria-label="期間">
              <SelectValue placeholder="期間" />
            </SelectTrigger>
            <SelectContent>
              {ADS_PERIOD_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
              ))}
            </SelectContent>
          </UiSelect>
        </div>
      </div>

      {/* フィルタ */}
      <div className="flex flex-wrap items-center gap-3 mb-6" {...(D ? verifyMark("AC1", "01", `${acSignature(D.byCampaign)}#${acSignature(D.byAdset)}`) : {})}>
        <Select label="種別" value={type} onChange={(v) => setType(v as typeof type)} options={[{ value: "all", label: "両方表示" }, { value: "shukyaku", label: "集客のみ" }, { value: "kyujin", label: "求人のみ" }]} />
        <Select label="区分" value={kubun} onChange={(v) => setKubun(v as typeof kubun)} options={[{ value: "all", label: "両方表示" }, { value: "chokuei", label: "直営のみ" }, { value: "fc", label: "FCのみ" }]} />
        <Select
          label="エリア"
          value={region}
          onChange={setRegion}
          options={[{ value: "all", label: "全エリア" }, ...(D?.filters.regionList || []).map((r) => ({ value: r, label: r }))]}
        />
        <Select
          label="店舗"
          value={store}
          onChange={setStore}
          options={[{ value: "all", label: "全店" }, ...(D?.filters.storeList || []).map((s) => ({ value: s, label: s }))]}
        />
        <Select label="ビュー" value={view} onChange={(v) => setView(v as typeof view)} options={[{ value: "store", label: "店舗別" }, { value: "campaign", label: "キャンペーン別" }, { value: "adset", label: "広告セット別" }]} />
        <button onClick={reset} className="text-xs text-primary hover:underline">
          リセット
        </button>
      </div>

      {loading && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground py-16 justify-center">
          <Loader2 className="w-4 h-4 animate-spin" />
          読み込み中…
        </div>
      )}
      {!loading && error && (
        <div className="rounded-xl border border-border/50 bg-muted/30 p-6 text-sm text-muted-foreground">
          データの取得に失敗しました（{error}）
        </div>
      )}

      {!loading && D && kpi && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
          {/* KPIカード */}
          <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-3 mb-6">
            <KpiCard
              label="LINE登録数"
              value={numf(kpi.lineTot)}
              sub={lineWindowNote ?? "流入タグ友だち"}
              subCls={lineWindowNote ? "font-medium text-amber-700" : undefined}
              subTestId={lineWindowNote ? "line-window-note" : undefined}
            />
            <KpiCard
              label="LINE登録単価"
              value={kpi.lineTot > 0 && Number.isFinite(kpi.lineSpend) ? formatYen(kpi.lineSpend / kpi.lineTot).text : PENDING_LABEL}
              sub={kpi.lineTot > 0 ? (lineWindowNote ? "同じ日数の消化額/LINE登録" : "消化額/LINE登録") : "登録が0のため単価を出せない"}
            />
            <KpiCard label="リード数" value={numf(kpi.lead)} sub={popLabel(kpi.leadPoP, "lead").text} subCls={popLabel(kpi.leadPoP, "lead").cls} />
            <KpiCard label="消化額" value={formatYen(kpi.spend).text} sub={popLabel(kpi.spendPoP, "spend").text} subCls={popLabel(kpi.spendPoP, "spend").cls} />
            <KpiCard label="CPL（リード単価）" value={kpi.cplV > 0 ? yen(kpi.cplV) : "—"} sub="消化額/リード" />
            <KpiCard label="CPC（クリック単価）" value={kpi.cpcV > 0 ? yen(kpi.cpcV) : "—"} sub="消化額/クリック" />
            <KpiCard label="CTR（リンククリック率）" value={kpi.ctrV > 0 ? pct(kpi.ctrV) : "—"} sub="クリック/インプ" />
            <KpiCard label="フリークエンシー（1日平均）" value={kpi.freqV > 0 ? fr(kpi.freqV) : "—"} sub="日ごとの値の平均。期間全体の値ではない" />
            <KpiCard
              label="新規来店数"
              value={newVisitKnown ? formatCount(totalNew).text : PENDING_LABEL}
              sub={newVisitKnown ? newLabel : "この期間の日次も月次も無い"}
            />
          </div>

          {/* 日次リード推移 */}
          {chartData.length > 0 && (
            <div className="rounded-2xl border border-border/60 bg-white/70 shadow-sm p-4 mb-6" {...verifyMark("AG1", "01", chartData.map((row) => `${row.集客},${row.求人}`).join(";"))}>
              <div className="text-sm font-bold text-foreground mb-3">日次リード推移（集客 / 求人）</div>
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={chartData} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" />
                  <XAxis dataKey="date" tick={{ fontSize: 10 }} interval="preserveStartEnd" />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="集客" stroke="#3b82f6" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="求人" stroke="#a855f7" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* テーブル群 */}
          <div className="space-y-6">
            {showShukyaku &&
              (view === "store" ? (
                <MetricTable typeKey="shukyaku" rows={storeRows} title="店舗別 一覧（直営・FC統合）" badge="集客" byStore={D.lmessage.byStoreShort} newByStore={newByStore} newSalesByStore={newSalesByStore} hpbCostOf={hpbCostOf} newVisitNoteOf={newVisitNoteOf} periodUntil={D.period.until} lineSpendOf={(name) => D.lineAligned.shukyakuByStore[name]?.spend ?? 0} />
              ) : (
                <NonStoreTable typeKey="shukyaku" rows={view === "campaign" ? D.byCampaign : D.byAdset} title={view === "campaign" ? "キャンペーン別 一覧" : "広告セット別 一覧"} badge="集客" labelCol={view === "campaign" ? "キャンペーン名" : "広告セット名"} />
              ))}
            {showKyujin &&
              (view === "store" ? (
                <MetricTable typeKey="kyujin" rows={regionRows} title="エリア別 一覧" badge="求人" byRegion={D.lmessage.byRegion} lineSpendOf={(name) => D.lineAligned.kyujinByRegion[name]?.spend ?? 0} />
              ) : (
                <NonStoreTable typeKey="kyujin" rows={view === "campaign" ? D.byCampaign : D.byAdset} title={view === "campaign" ? "キャンペーン別 一覧" : "広告セット別 一覧"} badge="求人" labelCol={view === "campaign" ? "キャンペーン名" : "広告セット名"} />
              ))}
            {showKyujin && <KyujinOtherNote lines={D.lmessage.kyujinOther} />}
          </div>

          <details className="group mt-6 rounded-xl border border-border/40 bg-muted/30 px-4 text-xs text-muted-foreground">
            <summary className="flex min-h-[44px] cursor-pointer list-none items-center gap-1 font-medium [&::-webkit-details-marker]:hidden">
              数字の定義
            </summary>
            <p className="pb-4 [word-break:auto-phrase] [text-wrap:pretty]">
            出典: Meta広告データ（SyncWith）＋ L Message 流入タグ。過去7日・過去30日・過去3ヶ月・過去6ヶ月は昨日まで（当日はまだ増える途中のため含めない）。今月は当月1日から今日まで。CPL警告しきい値=集客¥350超・求人¥3,000超、CTR=集客3%未満・求人2%未満で赤表示。LINE登録数は流入タグ友だちの期間内増分。端の日の行が無いときは、実際に使った行のあいだの日数で数え、登録単価の消化額と登録率のリードもその同じ日数で割る（按分はしない）。途中だけの欠けは合計を変えない。求人の流入タグで、名前の先頭が都道府県でも都市名でもないものは「その他（エリアなし）」として別に示す。同じ人にエリアの流入タグも付いていることがあり二重に数えないため、その他（エリアなし）は求人のエリア合計・全体のLINE登録合計・登録単価・登録率に含めない。同じ条件のタグが増えても自動でその他に入る。名前が「_」で始まるタグは集計しない。「新規（新規来店数）」はサロンボード実績。日次データ(daily_new)があれば選択期間に厳密一致で合算する。行の無い日は来店ゼロとして扱う（その日に取り消し以外の会計が無いと行を書かない。公式の月次合計と一致する）。データ全体の最新日が選択期間の最終日より前のときだけ、その最新日を警告する。系列が期間の途中から始まる店は、その開始日から集計し、開店前の日は含まない。日次が未反映の間は月次(該当月計)にフォールバック（KPIの注記に出所と範囲を表示）。HPB費用=月額¥55,000を、選択期間のうちその店が掲載している月だけ日数按分する（暦の1か月ちょうどなら月額。開店前で未掲載の店は0）。新規売上も同じ日数按分（暦の1か月ちょうどなら月次の金額そのまま）。CPA=(集客広告費+HPB費用)÷新規来店数、ROAS=按分後の新規売上÷(集客広告費+按分後のHPB費用)。CPL（リード単価）は広告費のみ。集計値のみで個人情報は含みません。
            </p>
            {lineMiddle.length > 0 && (
              <p className="pb-4 [word-break:auto-phrase] [text-wrap:pretty]" data-testid="line-middle-gaps">
                LINE登録の途中の欠け（{fmtMissing(lineMiddle)}）は合計への影響なし。
              </p>
            )}
          </details>
        </motion.div>
      )}
    </DashboardLayout>
  );
}
