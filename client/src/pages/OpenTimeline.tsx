/**
 * Page: 開店タイムライン（管理者向けビルドだけ）
 * 開店日は店舗マスタ、人数は採用画面と同じ計算。判断の色は付けない。超過は出さない。
 * 店をタップすると採用と同じ詳細窓を開く。
 */
import { useMemo, useReducer } from "react";
import { CalendarDays, ChevronRight } from "lucide-react";
import DashboardLayout from "@/components/DashboardLayout";
import { RecruitStoreDialog } from "@/components/RecruitStoreDialog";
import { STORE_MASTER } from "@/data/storeMaster";
import snapshotJson from "@/data/recruitSummary.json";
import { attachSlots, formatRemaining, sumSlots } from "@/lib/recruitHeadcount";
import { CLOSED_RECRUIT_MODAL, recruitModalReducer } from "@/lib/recruitMeter";
import { buildOpenTimeline, todayYmd, type TimelineEntry } from "@/lib/openTimeline";
import { peopleByStore, summarizeRecruit, type RecruitSnapshot } from "@/lib/recruitSummary";
import { formatJstShort } from "@/lib/taskSummary";

const SNAPSHOT = snapshotJson as RecruitSnapshot;

function afterText(entry: TimelineEntry): string {
  const s = entry.slots;
  return `あと 社員${formatRemaining(s.remaining.社員)}・パート${formatRemaining(s.remaining.パート)}`;
}

function plannedText(entry: TimelineEntry): string {
  return `採用予定 社員${entry.row.planned.社員}・パート${entry.row.planned.パート}`;
}

function Row({ entry, onOpen, showDays }: { entry: TimelineEntry; onOpen: (store: string) => void; showDays?: boolean }) {
  return (
    <button
      type="button"
      className="w-full border-t border-border/40 py-3 text-left"
      data-testid="verify-open-row"
      data-verify-store={entry.store}
      data-verify-opened-on={entry.openedOn ?? "none"}
      data-verify-days={entry.days === null ? "none" : String(entry.days)}
      onClick={() => onOpen(entry.store)}
    >
      <span className="flex items-start justify-between gap-3">
        <span className="min-w-0 flex-1 whitespace-normal break-words text-sm font-medium leading-snug">{entry.store}</span>
        {showDays && entry.days !== null && <span className="shrink-0 text-sm tabular-nums text-muted-foreground">あと {entry.days}日</span>}
      </span>
      <span className="mt-1 block whitespace-normal break-words text-xs text-muted-foreground">
        {entry.openedOn ?? "開店日未定"}
        {" · "}
        {afterText(entry)}
        {showDays ? ` · 候補 ${entry.row.selecting}人` : ""}
      </span>
    </button>
  );
}

export default function OpenTimeline() {
  const today = useMemo(() => todayYmd(), []);
  const summary = useMemo(() => summarizeRecruit(SNAPSHOT, STORE_MASTER.map((m) => m.name)), []);
  const slotMap = useMemo(() => attachSlots(summary.stores, STORE_MASTER), [summary]);
  const timeline = useMemo(() => buildOpenTimeline(STORE_MASTER, summary.stores, today), [summary, today]);
  const people = useMemo(() => peopleByStore(SNAPSHOT), []);
  const [modal, dispatch] = useReducer(recruitModalReducer, CLOSED_RECRUIT_MODAL);
  const byName = useMemo(() => new Map(timeline.upcoming.concat(timeline.undated, timeline.past).map((e) => [e.store, e])), [timeline]);
  const selected = modal.store ? byName.get(modal.store) : undefined;
  const next = timeline.next;
  const total = useMemo(() => sumSlots(summary.stores.map((r) => slotMap.get(r.store)!)), [summary, slotMap]);

  return (
    <DashboardLayout breadcrumbs={[{ label: "開店タイムライン" }]}>
      <div className="space-y-5" data-testid="verify-open-root" data-verify-today={today}>
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-foreground">
            <CalendarDays className="h-5 w-5 text-primary" />
            開店タイムライン
            <span className="ml-auto text-xs font-normal tabular-nums whitespace-nowrap text-muted-foreground">
              {formatJstShort(SNAPSHOT.syncedAt)} 時点
            </span>
          </h1>
        </div>

        <section className="rounded-2xl border border-border/60 bg-white/70 p-4 shadow-sm">
          <p className="text-xs text-muted-foreground">次の開店</p>
          {next ? (
            <>
              <p className="mt-1 whitespace-normal break-words text-lg font-bold">{next.store}</p>
              <p className="text-sm tabular-nums text-muted-foreground">{next.openedOn} · あと {next.days}日</p>
              <p className="mt-1 text-sm">{afterText(next)} · 候補 {next.row.selecting}人</p>
            </>
          ) : (
            <p className="mt-1 text-sm">これからの開店はありません</p>
          )}
          <p className="mt-2 text-xs text-muted-foreground">
            全店のあと 社員{formatRemaining(total.remaining.社員)}・パート{formatRemaining(total.remaining.パート)}
          </p>
        </section>

        <section aria-label="これからの開店">
          {timeline.upcoming.map((entry) => (
            <Row key={entry.store} entry={entry} showDays onOpen={(store) => dispatch({ type: "open", store })} />
          ))}
          {timeline.upcoming.length === 0 && <p className="text-sm text-muted-foreground">これからの開店はありません</p>}
        </section>

        <section className="space-y-2 text-sm" aria-label="開店日未定">
          <p className="font-medium">開店日未定</p>
          {timeline.undated.map((entry) => (
            <button
              key={entry.store}
              type="button"
              className="block w-full border-t border-border/40 py-2 text-left"
              data-testid="verify-open-row"
              data-verify-store={entry.store}
              data-verify-opened-on="none"
              data-verify-days="none"
              onClick={() => dispatch({ type: "open", store: entry.store })}
            >
              <span className="block whitespace-normal break-words font-medium">{entry.store}</span>
              <span className="text-xs text-muted-foreground">
                {afterText(entry)} · {plannedText(entry)}
              </span>
            </button>
          ))}
          {timeline.undated.length === 0 && <p className="text-muted-foreground">なし</p>}
        </section>

        <details className="group border-t border-border/40">
          <summary className="flex min-h-[48px] cursor-pointer list-none items-center gap-1.5 py-2 text-sm [&::-webkit-details-marker]:hidden">
            <ChevronRight className="h-3.5 w-3.5 flex-none text-muted-foreground transition-transform group-open:rotate-90" aria-hidden />
            それより前に開店した店 {timeline.past.length}
          </summary>
          <div className="pb-2">
            {timeline.past.map((entry) => (
              <Row key={entry.store} entry={entry} onOpen={(store) => dispatch({ type: "open", store })} />
            ))}
          </div>
        </details>

        <RecruitStoreDialog
          open={modal.open}
          row={selected?.row}
          slots={selected?.slots}
          people={selected ? people.get(selected.store) : undefined}
          onClose={() => dispatch({ type: "close" })}
          onEscape={() => dispatch({ type: "escape" })}
          onBackdrop={() => dispatch({ type: "backdrop" })}
        />
      </div>
    </DashboardLayout>
  );
}
