/*
 * Design: Atelier Blanc — クリーンアトリエ
 * Page: NPS調査結果詳細（店舗単位の集計ページ）
 * Colors: Warm white base, teal green for NPS, monet water-blue accent
 */
import { useParams } from "wouter";
import { useState, useMemo } from "react";
import { motion } from "framer-motion";
import {
  BarChart3, Calendar, TrendingUp, TrendingDown, Users, MessageSquare,
  ThumbsUp, Minus, ThumbsDown, ChevronDown, ChevronUp, Star,
  Trophy, Target, AlertTriangle, AlertCircle,
  Lightbulb, CheckCircle2, ArrowUpRight
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PeriodSelector, getDefaultPeriodSelection, getFilterMonths, getPeriodLabel } from "@/components/PeriodSelector";
import type { PeriodSelection } from "@/components/PeriodSelector";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import ScoreDetailModal from "@/components/ScoreDetailModal";
import DashboardLayout from "@/components/DashboardLayout";
import { useNpsData, calculateStoreStats, filterByMonth, getAvailableMonths } from "@/hooks/useNpsData";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { NpsRecord, StoreStats } from "@/hooks/useNpsData";
import { generateStoreAdvice } from "@/lib/npsAdvice";
import type { NpsAdvice } from "@/lib/npsAdvice";
import { getNpsClass, NPS_INDUSTRY_AVERAGE, getAllNpsClasses } from "@/lib/npsClass";
import { useStores } from "@/hooks/useStores";
import { rankNpsStaff } from "@/lib/npsStaffRanking";
import { isRetiredInRoster, isRetiredStaff } from "@/lib/newBadge";
import { resolveStaffDisplayName } from "@/lib/staffDisplayName";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend, LineChart, Line, AreaChart, Area
} from "recharts";

const NPS_COLORS = {
  promoter: "#2D9C8F",
  passive: "#E5B85C",
  detractor: "#C75C5C",
};

function NpsGaugeLarge({ score }: { score: number }) {
  const npsClass = getNpsClass(score);
  return (
    <div className="flex flex-col items-center">
      <div className="w-36 h-36 rounded-full border-[6px] flex items-center justify-center" style={{ borderColor: npsClass.color }}>
        <div className="text-center">
          <div className="font-mono-data text-4xl font-bold" style={{ color: npsClass.color }}>
            {score > 0 ? "+" : ""}{score}
          </div>
          <div className="text-[10px] text-muted-foreground mt-1">NPS Score</div>
        </div>
      </div>
      <div className="mt-3 flex flex-col items-center gap-1.5">
        <span
          className="text-sm font-semibold px-3 py-1 rounded-full"
          style={{ color: npsClass.color, backgroundColor: npsClass.bgColor, border: `1px solid ${npsClass.borderColor}` }}
        >
          {npsClass.label}
        </span>
        <span className="text-[11px] text-muted-foreground">{npsClass.description}</span>
        <span className="text-[10px] text-muted-foreground/70">
          美容室業界平均: {NPS_INDUSTRY_AVERAGE}
        </span>
      </div>
    </div>
  );
}

function NpsClassLegend() {
  const classes = getAllNpsClasses();
  const labels = [
    { range: "70以上", ...classes[0].npsClass },
    { range: "50〜69", ...classes[1].npsClass },
    { range: "20〜49", ...classes[2].npsClass },
    { range: "0〜19", ...classes[3].npsClass },
    { range: "0未満", ...classes[4].npsClass },
  ];
  return (
    <Card className="border-border/50 shadow-sm">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium text-foreground">クラス分類基準</CardTitle>
      </CardHeader>
      <CardContent className="p-4 pt-0">
        <div className="space-y-2">
          {labels.map((item) => (
            <div key={item.label} className="flex items-center gap-2.5">
              <span
                className="text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 w-[90px] text-center"
                style={{ color: item.color, backgroundColor: item.bgColor, border: `1px solid ${item.borderColor}` }}
              >
                {item.label}
              </span>
              <span className="text-[10px] font-mono-data text-muted-foreground w-[50px] shrink-0">{item.range}</span>
              <span className="text-[10px] text-muted-foreground truncate">{item.description}</span>
            </div>
          ))}
        </div>
        <div className="mt-3 pt-3 border-t border-border/50">
          <p className="text-[10px] text-muted-foreground leading-relaxed">
            美容室業界平均NPS: <span className="font-mono-data font-semibold">{NPS_INDUSTRY_AVERAGE}</span>（推定値）。日本ではNPSがマイナスになりやすい傾向があります。
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

const ADVICE_ICONS = {
  trophy: Trophy,
  thumbsUp: ThumbsUp,
  target: Target,
  alertTriangle: AlertTriangle,
  alertCircle: AlertCircle,
};

function NpsAdvicePanel({ stats, records }: { stats: StoreStats; records: NpsRecord[] }) {
  const advice = useMemo(() => generateStoreAdvice(stats, records), [stats, records]);
  const npsClass = getNpsClass(stats.npsScore);
  const IconComponent = ADVICE_ICONS[advice.icon];

  return (
    <div className="mb-8">
      <h2 className="text-lg font-bold text-foreground mb-4 flex items-center gap-2">
        <Lightbulb className="w-5 h-5 text-[#E5B85C]" />
        総合アドバイス
      </h2>
      <Card className="border-border/50 shadow-sm overflow-hidden">
        {/* Summary Banner */}
        <div className="px-5 py-4 flex items-start gap-3" style={{ backgroundColor: npsClass.bgColor }}>
          <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5" style={{ backgroundColor: npsClass.color + "18" }}>
            <IconComponent className="w-5 h-5" style={{ color: npsClass.color }} />
          </div>
          <p className="text-sm text-foreground/90 leading-relaxed">{advice.summary}</p>
        </div>

        <CardContent className="p-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Strengths */}
            <div>
              <div className="flex items-center gap-1.5 mb-3">
                <CheckCircle2 className="w-4 h-4 text-[#2D9C8F]" />
                <h4 className="text-sm font-semibold text-foreground">強み</h4>
              </div>
              <ul className="space-y-2">
                {advice.strengths.map((s, i) => (
                  <li key={i} className="text-xs text-muted-foreground leading-relaxed flex gap-2">
                    <span className="w-1 h-1 rounded-full bg-[#2D9C8F] mt-1.5 shrink-0" />
                    {s}
                  </li>
                ))}
              </ul>
            </div>

            {/* Improvements */}
            <div>
              <div className="flex items-center gap-1.5 mb-3">
                <Target className="w-4 h-4 text-[#E5B85C]" />
                <h4 className="text-sm font-semibold text-foreground">改善ポイント</h4>
              </div>
              <ul className="space-y-2">
                {advice.improvements.map((s, i) => (
                  <li key={i} className="text-xs text-muted-foreground leading-relaxed flex gap-2">
                    <span className="w-1 h-1 rounded-full bg-[#E5B85C] mt-1.5 shrink-0" />
                    {s}
                  </li>
                ))}
              </ul>
            </div>

            {/* Action Items */}
            <div>
              <div className="flex items-center gap-1.5 mb-3">
                <ArrowUpRight className="w-4 h-4 text-primary" />
                <h4 className="text-sm font-semibold text-foreground">アクションプラン</h4>
              </div>
              <ul className="space-y-2">
                {advice.actionItems.map((s, i) => (
                  <li key={i} className="text-xs text-muted-foreground leading-relaxed flex gap-2">
                    <span className="w-1 h-1 rounded-full bg-primary mt-1.5 shrink-0" />
                    {s}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function StatCard({ label, value, subtext, icon: Icon, color }: {
  label: string; value: string; subtext?: string; icon: any; color: string;
}) {
  return (
    <Card className="border-border/50 shadow-sm">
      <CardContent className="p-5">
        <div className="flex items-start justify-between mb-3">
          <Icon className="w-5 h-5" style={{ color }} />
        </div>
        <div className="font-mono-data text-2xl md:text-3xl font-bold text-foreground">{value}</div>
        <div className="text-xs text-muted-foreground mt-1">{label}</div>
        {subtext && <div className="text-[10px] text-muted-foreground/70 mt-0.5">{subtext}</div>}
      </CardContent>
    </Card>
  );
}

function ReviewCard({ record }: { record: NpsRecord }) {
  const [expanded, setExpanded] = useState(false);
  const scoreColor = record.npsScore >= 9 ? NPS_COLORS.promoter : record.npsScore >= 7 ? NPS_COLORS.passive : NPS_COLORS.detractor;

  return (
    <Card className="border-border/50 shadow-sm">
      <CardContent className="p-4">
        <div className="flex items-start gap-3">
          <div
            className="w-9 h-9 rounded-full flex items-center justify-center text-white text-sm font-mono-data font-bold shrink-0"
            style={{ backgroundColor: scoreColor }}
          >
            {record.npsScore}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs text-muted-foreground">{record.menu}</span>
              <span className="text-[10px] text-muted-foreground">{record.date.split(" ")[0]}</span>
            </div>
            {record.review && (
              <div>
                <p className={`text-sm text-foreground/80 leading-relaxed ${!expanded ? "line-clamp-2" : ""}`}>
                  {record.review}
                </p>
                {record.review.length > 100 && (
                  <button
                    onClick={() => setExpanded(!expanded)}
                    className="text-xs text-primary hover:text-primary/80 mt-1 flex items-center gap-0.5"
                  >
                    {expanded ? (
                      <>閉じる <ChevronUp className="w-3 h-3" /></>
                    ) : (
                      <>続きを読む <ChevronDown className="w-3 h-3" /></>
                    )}
                  </button>
                )}
              </div>
            )}
            {/* Category tags */}
            <div className="flex flex-wrap gap-1.5 mt-2">
              {record.priceComment && (
                <span className="text-[10px] bg-muted px-2 py-0.5 rounded-full text-muted-foreground">
                  金額: {record.priceComment.split(",")[0].trim()}
                </span>
              )}
              {record.spaceComment && (
                <span className="text-[10px] bg-muted px-2 py-0.5 rounded-full text-muted-foreground">
                  空間: {record.spaceComment.split(",")[0].trim()}
                </span>
              )}
              {record.staffComment && (
                <span className="text-[10px] bg-muted px-2 py-0.5 rounded-full text-muted-foreground">
                  スタッフ: {record.staffComment.split(",")[0].trim()}
                </span>
              )}
              {record.finishComment && (
                <span className="text-[10px] bg-muted px-2 py-0.5 rounded-full text-muted-foreground">
                  仕上がり: {record.finishComment.split(",")[0].trim()}
                </span>
              )}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export default function NpsOverview() {
  const params = useParams<{ storeId: string }>();
  const storeId = decodeURIComponent(params.storeId || "");
  const { npsAliasMap, isNewStore } = useStores();
  const { records, loading, error, lastUpdated, refresh } = useNpsData(npsAliasMap);
  const allMonths = useMemo(() => getAvailableMonths(records), [records]);
  const [periodSelection, setPeriodSelection] = useState<PeriodSelection>(getDefaultPeriodSelection());
  const [reviewFilter, setReviewFilter] = useState<string>("all");
  const [selectedScore, setSelectedScore] = useState<number | null>(null);

  const storeRecords = useMemo(() => {
    const filtered = records.filter((r) => r.storeShort === storeId);
    const filterM = getFilterMonths(periodSelection, allMonths);
    if (filterM === "all") return filtered;
    return filtered.filter(r => {
      if (!r.date) return false;
      const ym = r.date.substring(0, 7).replace(/\//g, "-");
      return filterM.includes(ym);
    });
  }, [records, storeId, periodSelection, allMonths]);

  const storeStats = useMemo(() => {
    if (storeRecords.length === 0) return null;
    const stats = calculateStoreStats(storeRecords);
    return stats.find((s) => s.shortName === storeId) || null;
  }, [storeRecords, storeId]);

  const staffRanking = useMemo(
    () => rankNpsStaff(storeRecords.filter(r => periodSelection.mode === "all"
      ? !isRetiredInRoster(r.staff, r.storeShort)
      : !isRetiredStaff(r.staff, r.storeShort, r.date.slice(0, 7).replace(/\//g, "-")))),
    [storeRecords, periodSelection.mode],
  );

  // Monthly trend data
  const monthlyTrend = useMemo(() => {
    const storeAll = records.filter((r) => r.storeShort === storeId);
    const months = getAvailableMonths(storeAll).reverse();
    return months.map((m) => {
      const monthRecs = filterByMonth(storeAll, m);
      const total = monthRecs.length;
      if (total === 0) return { month: m, nps: 0, avg: 0, count: 0 };
      const promoters = monthRecs.filter((r) => r.npsScore >= 9).length;
      const detractors = monthRecs.filter((r) => r.npsScore <= 6).length;
      const nps = Math.round(((promoters - detractors) / total) * 100);
      const avg = Math.round((monthRecs.reduce((s, r) => s + r.npsScore, 0) / total) * 10) / 10;
      const [y, mo] = m.split("-");
      return { month: `${parseInt(mo)}月`, nps, avg, count: total };
    });
  }, [records, storeId]);

  // Score distribution
  const scoreDistribution = useMemo(() => {
    const dist: Record<number, number> = {};
    for (let i = 0; i <= 10; i++) dist[i] = 0;
    storeRecords.forEach((r) => {
      if (r.npsScore >= 0 && r.npsScore <= 10) dist[r.npsScore]++;
    });
    return Object.entries(dist).map(([score, count]) => ({
      score: parseInt(score),
      count,
      fill: parseInt(score) >= 9 ? NPS_COLORS.promoter : parseInt(score) >= 7 ? NPS_COLORS.passive : NPS_COLORS.detractor,
    }));
  }, [storeRecords]);

  // Pie data
  const pieData = useMemo(() => {
    if (!storeStats) return [];
    return [
      { name: "推奨者 (9-10)", value: storeStats.promoters, fill: NPS_COLORS.promoter },
      { name: "中立者 (7-8)", value: storeStats.passives, fill: NPS_COLORS.passive },
      { name: "批判者 (0-6)", value: storeStats.detractors, fill: NPS_COLORS.detractor },
    ];
  }, [storeStats]);

  // Category analysis
  const categoryAnalysis = useMemo(() => {
    const analyze = (field: keyof NpsRecord) => {
      const counts: Record<string, number> = {};
      storeRecords.forEach((r) => {
        const val = r[field] as string;
        if (!val) return;
        val.split(",").forEach((v) => {
          const trimmed = v.trim();
          if (trimmed) counts[trimmed] = (counts[trimmed] || 0) + 1;
        });
      });
      return Object.entries(counts)
        .sort((a, b) => b[1] - a[1])
        .map(([name, value]) => ({ name, value, pct: Math.round((value / storeRecords.length) * 100) }));
    };
    return {
      price: analyze("priceComment"),
      space: analyze("spaceComment"),
      staff: analyze("staffComment"),
      finish: analyze("finishComment"),
    };
  }, [storeRecords]);


  // Filtered reviews
  const filteredReviews = useMemo(() => {
    let filtered = storeRecords;
    if (reviewFilter === "promoter") filtered = filtered.filter((r) => r.npsScore >= 9);
    else if (reviewFilter === "passive") filtered = filtered.filter((r) => r.npsScore >= 7 && r.npsScore <= 8);
    else if (reviewFilter === "detractor") filtered = filtered.filter((r) => r.npsScore <= 6);
    return filtered.filter((r) => r.review);
  }, [storeRecords, reviewFilter]);

  const formatMonth = (ym: string) => {
    const [y, m] = ym.split("-");
    return `${y}年${parseInt(m)}月`;
  };

  return (
    <DashboardLayout
      breadcrumbs={[
        { label: storeId, href: `/store/${encodeURIComponent(storeId)}` },
        { label: "NPS調査結果" },
      ]}
      lastUpdated={lastUpdated}
      onRefresh={refresh}
      loading={loading}
    >
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-foreground mb-1">
            NPS調査結果
          </h1>
          <p className="text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              {storeId}
              {isNewStore(storeId) && (
                <span className="text-[10px] font-bold text-orange-600 bg-orange-50 border border-orange-200 rounded px-1 py-0.5 leading-none">NEW</span>
              )}
            </span>
            {" "}— 顧客満足度調査の詳細分析
          </p>
        </div>
        <div className="flex items-center gap-2">
          <PeriodSelector
            allMonths={allMonths}
            selection={periodSelection}
            onChange={setPeriodSelection}
          />
        </div>
      </div>

      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="border-border/50 animate-pulse">
              <CardContent className="p-8"><div className="h-40 bg-muted rounded" /></CardContent>
            </Card>
          ))}
        </div>
      ) : storeStats ? (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-8">
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="col-span-2 md:col-span-1 md:row-span-2">
              <Card className="border-border/50 shadow-sm h-full">
                <CardContent className="p-5 flex flex-col items-center justify-center h-full">
                  <NpsGaugeLarge score={storeStats.npsScore} />
                </CardContent>
              </Card>
            </motion.div>
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
              <StatCard label="回答数" value={`${storeStats.totalResponses}`} icon={Users} color="oklch(0.58 0.1 230)" />
            </motion.div>
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
              <StatCard label="平均スコア" value={`${storeStats.avgScore}`} subtext="/ 10" icon={BarChart3} color="oklch(0.58 0.04 145)" />
            </motion.div>
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}>
              <StatCard label="推奨者率" value={`${storeStats.promoterPct}%`} subtext={`${storeStats.promoters}件`} icon={ThumbsUp} color={NPS_COLORS.promoter} />
            </motion.div>
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
              <StatCard label="批判者率" value={`${storeStats.detractorPct}%`} subtext={`${storeStats.detractors}件`} icon={ThumbsDown} color={NPS_COLORS.detractor} />
            </motion.div>
          </div>

          {/* NPS Advice Section */}
          <NpsAdvicePanel stats={storeStats} records={storeRecords} />

          {/* NPS Class Legend */}
          <div className="mb-8">
            <NpsClassLegend />
          </div>

          <Card className="border-border/50 shadow-sm mb-8">
            <CardHeader><CardTitle className="text-base">スタッフ別NPS順位</CardTitle></CardHeader>
            <CardContent>
              {staffRanking.length === 0 ? (
                <p className="text-sm text-muted-foreground">この期間に担当者付きの対象回答はありません。</p>
              ) : (
                <table className="w-full text-sm">
                  <thead><tr className="text-muted-foreground border-b">
                    <th scope="col" className="text-left px-1 py-2">順位</th>
                    <th scope="col" className="text-left px-1 py-2">スタッフ</th>
                    <th scope="col" className="text-right px-1 py-2">NPS</th>
                    <th scope="col" className="text-right px-1 py-2">回答数</th>
                    <th scope="col" className="text-right px-1 py-2">クラス</th>
                  </tr></thead>
                  <tbody>{staffRanking.map(row => (
                    <tr key={row.name} className="border-b last:border-0">
                      <td className="px-1 py-2">{row.rank}位</td>
                      <td className="px-1 py-2">{resolveStaffDisplayName(row.name, row.store)}</td>
                      <td className="text-right px-1 py-2">{row.score > 0 ? "+" : ""}{row.score}</td>
                      <td className="text-right px-1 py-2">{row.count}件</td>
                      <td className="text-right px-1 py-2" style={{ color: getNpsClass(row.score).color }}>{getNpsClass(row.score).label}</td>
                    </tr>
                  ))}</tbody>
                </table>
              )}
              <p className="mt-2 text-xs text-muted-foreground">担当者が未選択の回答は店舗全体のNPSには含まれますが、この順位には含まれません。回答が少ない場合は件数も合わせてご覧ください。</p>
            </CardContent>
          </Card>

          {/* Charts Section */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-8">
            {/* Monthly Trend */}
            {monthlyTrend.length > 1 && (
              <Card className="border-border/50 shadow-sm">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-foreground flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-[#2D9C8F]" />
                    月別NPS推移
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-4">
                  <ResponsiveContainer width="100%" height={240}>
                    <AreaChart data={monthlyTrend} margin={{ top: 10, right: 10, bottom: 5, left: -10 }}>
                      <defs>
                        <linearGradient id="npsGradient" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#2D9C8F" stopOpacity={0.3} />
                          <stop offset="95%" stopColor="#2D9C8F" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e5e5e5" />
                      <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} domain={[-100, 100]} />
                      <Tooltip
                        contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid #e5e5e5" }}
                        formatter={(value: number, name: string) => {
                          if (name === "nps") return [`${value}`, "NPS"];
                          return [`${value}`, name];
                        }}
                      />
                      <Area type="monotone" dataKey="nps" stroke="#2D9C8F" strokeWidth={2} fill="url(#npsGradient)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            )}

            {/* Score Distribution */}
            <Card className="border-border/50 shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-foreground flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-primary" />
                  スコア分布
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4">
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={scoreDistribution} margin={{ top: 10, right: 10, bottom: 5, left: -10 }} style={{ cursor: "pointer" }} onClick={(state: any) => { if (state && state.activePayload && state.activePayload[0]) { const d = state.activePayload[0].payload; if (d.count > 0) setSelectedScore(d.score); } }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e5e5" />
                    <XAxis dataKey="score" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid #e5e5e5" }}
                      formatter={(value: number) => [`${value}件`, "回答数"]}
                    />
                    <Bar dataKey="count" radius={[4, 4, 0, 0]} cursor="pointer">
                      {scoreDistribution.map((entry, idx) => (
                        <Cell key={idx} fill={entry.fill} className="hover:opacity-80 transition-opacity" />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
                <p className="text-[10px] text-muted-foreground text-center mt-1">棒グラフをタップで該当アンケートを表示</p>
              </CardContent>
            </Card>

            {/* Pie Chart */}
            <Card className="border-border/50 shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-foreground">回答者構成</CardTitle>
              </CardHeader>
              <CardContent className="p-4">
                <ResponsiveContainer width="100%" height={240}>
                  <PieChart>
                    <Pie
                      data={pieData}
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={85}
                      paddingAngle={3}
                      dataKey="value"
                      label={({ name, percent }) => `${Math.round(percent * 100)}%`}
                      labelLine={false}
                    >
                      {pieData.map((entry, idx) => (
                        <Cell key={idx} fill={entry.fill} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid #e5e5e5" }}
                      formatter={(value: number, name: string) => [`${value}件`, name]}
                    />
                    <Legend wrapperStyle={{ fontSize: 11 }} iconType="circle" iconSize={8} />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            {/* Monthly Response Count */}
            {monthlyTrend.length > 1 && (
              <Card className="border-border/50 shadow-sm">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-foreground flex items-center gap-2">
                    <Users className="w-4 h-4 text-sage" />
                    月別回答数
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-4">
                  <ResponsiveContainer width="100%" height={240}>
                    <BarChart data={monthlyTrend} margin={{ top: 10, right: 10, bottom: 5, left: -10 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e5e5e5" />
                      <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip
                        contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid #e5e5e5" }}
                        formatter={(value: number) => [`${value}件`, "回答数"]}
                      />
                      <Bar dataKey="count" fill="oklch(0.58 0.1 230)" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            )}
          </div>

          {/* Category Analysis */}
          <section className="mb-8">
            <h2 className="text-lg font-bold text-foreground mb-4 flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-primary" />
              カテゴリ別評価分析
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                { label: "金額について", data: categoryAnalysis.price, color: "#4A90B8" },
                { label: "空間について", data: categoryAnalysis.space, color: "#4A90B8" },
                { label: "スタッフについて", data: categoryAnalysis.staff, color: "#2D9C8F" },
                { label: "仕上がりについて", data: categoryAnalysis.finish, color: "#E5B85C" },
              ].map((cat) => (
                <Card key={cat.label} className="border-border/50 shadow-sm">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium text-foreground">{cat.label}</CardTitle>
                  </CardHeader>
                  <CardContent className="p-4 pt-0">
                    {cat.data.length > 0 ? (
                      <div className="space-y-2.5">
                        {cat.data.map((item) => (
                          <div key={item.name}>
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-xs text-muted-foreground truncate max-w-[70%]">{item.name}</span>
                              <span className="text-sm font-mono-data text-foreground">{item.pct}% ({item.value}件)</span>
                            </div>
                            <div className="h-2 bg-muted rounded-full overflow-hidden">
                              <div
                                className="h-full rounded-full transition-all duration-500"
                                style={{ width: `${item.pct}%`, backgroundColor: cat.color + "80" }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground py-4 text-center">NPS —</p>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>

          {/* Reviews Section */}
          <section>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
                <Star className="w-5 h-5 text-[#E5B85C]" />
                レビュー一覧
                <span className="text-sm font-normal text-muted-foreground">({filteredReviews.length}件)</span>
              </h2>
              <Tabs value={reviewFilter} onValueChange={setReviewFilter}>
                <TabsList className="bg-muted/50">
                  <TabsTrigger value="all" className="text-xs">全て</TabsTrigger>
                  <TabsTrigger value="promoter" className="text-xs">推奨者</TabsTrigger>
                  <TabsTrigger value="passive" className="text-xs">中立者</TabsTrigger>
                  <TabsTrigger value="detractor" className="text-xs">批判者</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
            <div className="space-y-3">
              {filteredReviews.length > 0 ? (
                filteredReviews.map((r, i) => (
                  <motion.div
                    key={r.no + "-" + i}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(0.03 * i, 0.5) }}
                  >
                    <ReviewCard record={r} />
                  </motion.div>
                ))
              ) : (
                <Card className="border-border/50">
                  <CardContent className="p-8 text-center text-muted-foreground text-sm">
                    該当するレビューはありません
                  </CardContent>
                </Card>
              )}
            </div>
          </section>
        </>
      ) : (
        <Card className="border-border/50">
          <CardContent className="p-12 text-center text-muted-foreground">
            <BarChart3 className="w-12 h-12 mx-auto mb-4 text-muted-foreground/30" />
            <p className="text-lg font-medium mb-2">この期間のNPSデータはありません</p>
            <p className="text-sm">別の期間を選択してください</p>
          </CardContent>
        </Card>
      )}
      {/* Score Detail Modal */}
      <ScoreDetailModal
        selectedScore={selectedScore}
        onClose={() => setSelectedScore(null)}
        records={storeRecords}
      />
    </DashboardLayout>
  );
}
