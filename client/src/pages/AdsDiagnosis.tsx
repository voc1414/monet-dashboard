/**
 * 集客広告 店舗診断（管理者ビルドだけ）。
 * 最初に出すのは院の判定とやること1行、それに全店の短い合計だけ。
 * 数字・ルール・確認中・データなし・前回比はタップで開く。
 */
import { useState } from "react";
import { ChevronRight } from "lucide-react";
import DashboardLayout from "@/components/DashboardLayout";
import {
  CURRENT_ADS_DIAGNOSIS,
  lpMetricLines,
  snapshotFixedLabel,
  storesInGradeOrder,
  type DiagnosisGrade,
  type DiagnosisStore,
} from "@/data/adsDiagnosis";
import { useSalonBoardDailyNew } from "@/hooks/useSalonBoardDailyNew";
import {
  beforeOpening,
  BEFORE_OPENING_LABEL,
  diagnosisLineUnit,
  diagnosisNewVisits,
  diagnosisPendingLines,
  diagnosisSlots,
  shownEarlyNewVisits,
  shownEarlySlots,
  formatCount,
  formatPendingPercent,
  formatPendingYen,
  formatYen,
  parseYmdRange,
  PENDING_LABEL,
  type VisitRow,
} from "@/lib/metricGap";

const GRADE_LABEL: Record<DiagnosisGrade, string> = {
  A: "A 枠不足",
  B: "B 広告・LP",
  C: "C",
};

const GRADE_PILL: Record<DiagnosisGrade, string> = {
  A: "bg-[#f8eef0] text-[#8d4452]",
  B: "bg-[#fbf3ea] text-[#8a5a28]",
  C: "bg-muted text-muted-foreground",
};

const GRADE_ROW: Record<DiagnosisGrade, string> = {
  A: "border-[#e7cfd4]",
  B: "border-[#eadcc8]",
  C: "border-border/50",
};

function yen(n: number): string {
  return "¥" + Math.round(n).toLocaleString("ja-JP");
}

function numOrNone(n: number | null, suffix = ""): string {
  if (n == null) return "データなし";
  return `${n.toLocaleString("ja-JP")}${suffix}`;
}

function pctOrNone(n: number | null): string {
  if (n == null) return "データなし";
  return `${n}%`;
}

function Metric({
  label,
  value,
  source,
}: {
  label: string;
  value: string;
  source: string;
}) {
  return (
    <div className="min-w-0 py-2">
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className="text-sm font-semibold text-foreground tabular-nums [word-break:auto-phrase]">{value}</div>
      {source ? (
        <div className="text-[10px] leading-snug text-muted-foreground [word-break:auto-phrase]">{source}</div>
      ) : null}
    </div>
  );
}

function withNote(source: string, note: string | null): string {
  return note ? `${note} · ${source}` : source;
}

function StoreRow({
  store,
  visitRows,
  visitLoading,
  early,
  slot,
}: {
  store: DiagnosisStore;
  visitRows: VisitRow[];
  visitLoading: boolean;
  early: boolean;
  slot: string;
}) {
  const [open, setOpen] = useState(false);
  const d = CURRENT_ADS_DIAGNOSIS;
  const period = parseYmdRange(d.periodAds);
  const src = (id: string) => {
    const s = d.sources.find((x) => x.id === id);
    return s ? `${s.label} · ${s.fetchedAt}` : "";
  };
  const slots = diagnosisSlots(store);
  const visits = visitLoading
    ? { text: "…", note: null }
    : diagnosisNewVisits({
        storeName: store.name,
        snapshot: store.newVisits,
        rows: visitRows,
        since: period?.since ?? "",
        until: period?.until ?? "",
      });
  const slotsShown = shownEarlySlots(slots, early);
  const visitsShown = shownEarlyNewVisits(store.name, visits, early);
  const spend = formatYen(store.spendYen);
  const line = formatCount(store.lineReg);
  const unit = diagnosisLineUnit(store.spendYen, store.lineReg, store.costPerRegYen);
  return (
    <li
      className={`rounded-2xl border bg-white shadow-sm ${early ? "border-border/40" : GRADE_ROW[store.grade]} ${early || store.grade === "C" ? "opacity-60" : ""}`}
      data-testid="verify-metric-row"
      data-verify-slot={slot}
      data-verify-d1={spend.text}
      data-verify-d2={line.text}
      data-verify-d3={unit.text}
      data-verify-d4={store.regRateNote ? `${store.regRateNote}（30日 ${pctOrNone(store.regRatePct)}）` : pctOrNone(store.regRatePct)}
      data-verify-d5={numOrNone(store.leads)}
      data-verify-d6={slotsShown.text}
      data-verify-d7={visitsShown.text}
      data-verify-d8={lpMetricLines(store, src("lp")).value}
      data-verify-d9={formatPendingPercent(store.ctrPct)}
      data-verify-d10={formatPendingYen(store.cpmYen)}
      data-verify-d11={early ? BEFORE_OPENING_LABEL : GRADE_LABEL[store.grade]}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full min-h-[56px] items-start gap-3 px-4 py-3 text-left"
        aria-expanded={open}
      >
        <span className={`mt-0.5 inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-bold ${early ? "bg-muted text-muted-foreground" : GRADE_PILL[store.grade]}`}>
          {early ? BEFORE_OPENING_LABEL : GRADE_LABEL[store.grade]}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold text-foreground">{store.name}</span>
          <span className="mt-0.5 block text-xs text-foreground/80 [word-break:auto-phrase] [text-wrap:pretty]">{store.action}</span>
        </span>
        <ChevronRight className={`mt-1 h-4 w-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-90" : ""}`} aria-hidden />
      </button>
      {open && (
        <div className="grid grid-cols-2 gap-x-4 border-t border-border/40 px-4 pb-2 sm:grid-cols-3">
          <Metric label="登録単価" value={unit.text} source={withNote(src("meta") + " ÷ " + "Lメッセージ", unit.note)} />
          <Metric
            label="登録率"
            value={store.regRateNote ? `${store.regRateNote}（30日 ${pctOrNone(store.regRatePct)}）` : pctOrNone(store.regRatePct)}
            source={"登録 ÷ Metaリード · " + src("line")}
          />
          <Metric label="CTR" value={formatPendingPercent(store.ctrPct)} source={src("meta")} />
          <Metric label="CPM" value={formatPendingYen(store.cpmYen)} source={src("meta")} />
          <Metric label="空き枠（2週間）" value={slotsShown.text} source={withNote(src("slots"), slotsShown.note)} />
          <Metric label="LP 95%到達" {...lpMetricLines(store, src("lp"))} />
          <Metric label="広告費" value={spend.text} source={withNote(src("meta"), spend.note)} />
          <Metric label="リード" value={numOrNone(store.leads)} source={src("meta")} />
          <Metric label="LINE登録" value={line.text} source={withNote(src("line"), line.note)} />
          <Metric label="新規来店" value={visitsShown.text} source={withNote(src("visits"), visitsShown.note)} />
        </div>
      )}
    </li>
  );
}

function Fold({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="group rounded-2xl border border-border/60 bg-white px-4">
      <summary className="flex min-h-[48px] cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-muted-foreground [&::-webkit-details-marker]:hidden">
        <ChevronRight className="h-4 w-4 flex-none transition-transform group-open:rotate-90" aria-hidden />
        {title}
      </summary>
      <div className="pb-4 text-sm text-foreground/80">{children}</div>
    </details>
  );
}

export default function AdsDiagnosis() {
  const d = CURRENT_ADS_DIAGNOSIS;
  const period = parseYmdRange(d.periodAds);
  const { data: dailyNew, loading: visitLoading } = useSalonBoardDailyNew();
  const visitRows: VisitRow[] = dailyNew.map((row) => ({
    store: row.store,
    date: row.date,
    newCount: row.newCount,
  }));
  const until = period?.until ?? "";
  const operating = storesInGradeOrder(d.stores.filter((store) => !beforeOpening(store.name, until)));
  const early = d.stores.filter((store) => beforeOpening(store.name, until));
  const counts = { A: 0, B: 0, C: 0 };
  for (const s of operating) counts[s.grade] += 1;
  const pendingLines = period
    ? diagnosisPendingLines(d.stores, visitRows, period.since, period.until, d.totals.spendYen, !visitLoading)
    : [`期間を読めないため数値は${PENDING_LABEL}`];

  return (
    <DashboardLayout breadcrumbs={[{ label: "店舗診断" }]}>
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-bold text-foreground">集客広告 店舗診断</h1>
          <p className="mt-1 text-sm font-semibold text-foreground" data-testid="diagnosis-fixed-label">
            {snapshotFixedLabel(d)}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">空き枠 {d.periodSlots}</p>
        </div>

        <section className="rounded-2xl border border-border/60 bg-white p-4 shadow-sm" data-testid="diagnosis-totals">
          <h2 className="mb-2 text-xs font-medium text-muted-foreground">全店合計</h2>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div>
              <dt className="text-[11px] text-muted-foreground">広告費</dt>
              <dd className="text-base font-bold tabular-nums" data-testid="verify-metric" data-verify-id="D12" data-verify-slot="01" data-verify-value={yen(d.totals.spendYen)}>{yen(d.totals.spendYen)}</dd>
            </div>
            <div>
              <dt className="text-[11px] text-muted-foreground">リード</dt>
              <dd className="text-base font-bold tabular-nums" data-testid="verify-metric" data-verify-id="D12" data-verify-slot="02" data-verify-value={d.totals.leads.toLocaleString("ja-JP")}>{d.totals.leads.toLocaleString("ja-JP")}</dd>
            </div>
            <div>
              <dt className="text-[11px] text-muted-foreground">LINE登録</dt>
              <dd className="text-base font-bold tabular-nums" data-testid="verify-metric" data-verify-id="D12" data-verify-slot="03" data-verify-value={d.totals.lineReg.toLocaleString("ja-JP")}>{d.totals.lineReg.toLocaleString("ja-JP")}</dd>
            </div>
            <div>
              <dt className="text-[11px] text-muted-foreground">登録単価</dt>
              <dd className="text-base font-bold tabular-nums" data-testid="verify-metric" data-verify-id="D12" data-verify-slot="04" data-verify-value={yen(d.totals.costPerRegYen)}>{yen(d.totals.costPerRegYen)}</dd>
            </div>
            <div>
              <dt className="text-[11px] text-muted-foreground">登録率</dt>
              <dd className="text-base font-bold tabular-nums" data-testid="verify-metric" data-verify-id="D12" data-verify-slot="05" data-verify-value={`${d.totals.regRatePct}%`}>{d.totals.regRatePct}%</dd>
            </div>
          </dl>
          <p className="mt-2 text-[11px] text-muted-foreground">
            A {counts.A} ／ B {counts.B} ／ C {counts.C}
            {early.length > 0 ? ` ／ ${BEFORE_OPENING_LABEL} ${early.length}` : ""}
          </p>
        </section>

        <ul className="space-y-2" data-testid="diagnosis-stores">
          {operating.map((store, index) => (
            <StoreRow key={store.name} store={store} visitRows={visitRows} visitLoading={visitLoading} early={false} slot={String(index + 1).padStart(2, "0")} />
          ))}
          {early.map((store, index) => (
            <StoreRow key={store.name} store={store} visitRows={visitRows} visitLoading={visitLoading} early slot={String(operating.length + index + 1).padStart(2, "0")} />
          ))}
        </ul>

        <Fold title="判定ルール">
          <ol className="list-decimal space-y-1 pl-5">
            {d.rules.map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ol>
        </Fold>
        <Fold title="確認中（判定と合計には入れていない）">
          <ul className="space-y-1">
            {d.pending.map((item) => (
              <li key={item}>・{item}</li>
            ))}
          </ul>
        </Fold>
        {pendingLines.length > 0 && (
          <Fold title="数値の確認中">
            <ul className="space-y-1" data-testid="diagnosis-metric-pending">
              {pendingLines.map((item) => (
                <li key={item}>・{item}</li>
              ))}
            </ul>
          </Fold>
        )}
        <Fold title="データなし">
          <ul className="space-y-1">
            {d.missing.map((item) => (
              <li key={item}>・{item}</li>
            ))}
          </ul>
        </Fold>
        <Fold title="前回からの判定の変化">
          <ul className="space-y-1">
            {d.stores.filter((s) => s.history).map((s) => (
              <li key={s.name}>・{s.name}：{s.history}</li>
            ))}
            <li>
              ・{d.stores.some((s) => s.history)
                ? "それ以外の院は、前回（11/27）の区分と同じ"
                : "11院とも前回（11/27）の区分と同じ"}
            </li>
          </ul>
        </Fold>
      </div>
    </DashboardLayout>
  );
}
