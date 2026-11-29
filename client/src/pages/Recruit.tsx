/**
 * Page: 採用（管理者向けビルドだけ）
 * 一覧はそろい具合メーター（案6）。店をタップすると同じページの窓で詳細を出す。
 * 数字は既存の理想・在籍・採用予定・あと。超過は出さない。
 * 照合用の data-verify-* は一覧に残す（別ページへ遷移しない）。
 */
import { useMemo, useReducer } from "react";
import { ChevronRight, UserPlus } from "lucide-react";
import DashboardLayout from "@/components/DashboardLayout";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { STORE_MASTER } from "@/data/storeMaster";
import snapshotJson from "@/data/recruitSummary.json";
import { formatJstShort } from "@/lib/taskSummary";
import {
  attachSlots,
  formatRemaining,
  formatSeat,
  formatSlot,
  sumSlots,
  verifySlotKeys,
  type StoreSlots,
} from "@/lib/recruitHeadcount";
import {
  partitionRecruitMeters,
  recruitModalReducer,
  shortStoreCount,
  CLOSED_RECRUIT_MODAL,
} from "@/lib/recruitMeter";
import {
  GROUP_LABEL,
  NAME_STAGES,
  peopleByStore,
  peopleMismatch,
  summarizeRecruit,
  UNDECIDED,
  verifyKeys,
  type RecruitPerson,
  type RecruitSnapshot,
  type StoreRow,
} from "@/lib/recruitSummary";

const SNAPSHOT = snapshotJson as RecruitSnapshot;

function Num({ n }: { n: number }) {
  return <span className={`tabular-nums ${n === 0 ? "text-muted-foreground/60" : ""}`}>{n}</span>;
}

function Chevron() {
  return <ChevronRight className="h-3.5 w-3.5 flex-none text-muted-foreground transition-transform group-open:rotate-90" aria-hidden />;
}

function StageList({ map }: { map: Record<string, number> }) {
  const entries = Object.entries(map).filter(([, n]) => n > 0);
  if (entries.length === 0) return <span className="text-muted-foreground">なし</span>;
  return (
    <>
      {entries.map(([k, n]) => (
        <span key={k} className="mr-3 whitespace-nowrap">
          {k || "空"} <Num n={n} />
        </span>
      ))}
    </>
  );
}

function verifyAttrs(row: StoreRow, slots: StoreSlots, total = false) {
  const k = verifyKeys(row);
  const sk = verifySlotKeys(slots);
  return {
    "data-testid": total ? "verify-recruit-total" : "verify-recruit-row",
    "data-verify-store": row.store,
    "data-verify-active": k.active,
    "data-verify-planned": k.planned,
    "data-verify-selecting": k.selecting,
    "data-verify-naitei": k.naitei,
    "data-verify-seats": sk.seats,
    "data-verify-ideal": sk.ideal,
    "data-verify-ideal-source": sk.idealSource,
    "data-verify-remaining": sk.remaining,
  };
}

function afterLine(slots: StoreSlots): string {
  return `あと 社員${formatRemaining(slots.remaining.社員)}・パート${formatRemaining(slots.remaining.パート)}`;
}

function MeterButton({
  row,
  slots,
  percent,
  onOpen,
}: {
  row: StoreRow;
  slots: StoreSlots;
  percent: number;
  onOpen: (store: string) => void;
}) {
  return (
    <button
      type="button"
      className="w-full border-t border-border/40 py-2.5 text-left"
      {...verifyAttrs(row, slots)}
      onClick={() => onOpen(row.store)}
    >
      <span className="flex items-start justify-between gap-3">
        <span className="min-w-0 flex-1 whitespace-normal break-words text-sm font-medium leading-snug text-foreground">{row.store}</span>
        <span className="shrink-0 text-sm font-bold tabular-nums text-foreground">{percent}%</span>
      </span>
      <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden>
        <span className="block h-2 rounded-full bg-emerald-600" style={{ width: `${percent}%` }} />
      </span>
      <span className="mt-1 block text-xs text-muted-foreground">{afterLine(slots)}</span>
    </button>
  );
}

function ColumnHead() {
  return <div className="grid grid-cols-2 gap-3 text-xs font-medium text-muted-foreground"><span>社員</span><span>パート</span></div>;
}

function PairRow({ label, staff, part, remain }: { label: string; staff: number | null; part: number | null; remain?: boolean }) {
  const fmt = remain ? formatRemaining : formatSlot;
  return (
    <div className="grid grid-cols-[4.5rem_1fr_1fr] items-baseline gap-3 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="tabular-nums">{fmt(staff)}</span>
      <span className="tabular-nums">{fmt(part)}</span>
    </div>
  );
}

function StoreModalBody({ row, people, slots }: { row: StoreRow; people?: RecruitPerson[]; slots: StoreSlots }) {
  const src = (s: StoreSlots["idealSource"]["社員"]) => (s === "manual" ? "手入力" : s === "auto" ? "自動" : "未設定");
  return (
    <div className="space-y-4 text-sm">
      <div className="space-y-2">
        <ColumnHead />
        <PairRow label="理想" staff={slots.ideal.社員} part={slots.ideal.パート} />
        <PairRow label="在籍" staff={row.active.社員} part={row.active.パート} />
        <PairRow label="採用予定" staff={row.planned.社員} part={row.planned.パート} />
        <PairRow label="あと" staff={slots.remaining.社員} part={slots.remaining.パート} remain />
      </div>
      <p className="text-sm">選考中 <span className="tabular-nums font-medium">{row.selecting}</span>人</p>
      <details className="group rounded-xl border border-border/60 px-3">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 py-2 text-sm font-medium [&::-webkit-details-marker]:hidden">
          <Chevron />
          在籍の人・内訳・数え方
        </summary>
        <div className="space-y-2 pb-3 text-xs leading-relaxed">
          <p>席数 {formatSeat(slots.seats)}。理想は社員 {src(slots.idealSource.社員)}・パート {src(slots.idealSource.パート)}。</p>
          <p>
            在籍の内訳: 正社員 <Num n={row.active.正社員} />・時短 <Num n={row.active.時短} />・日短 <Num n={row.active.日短} />
            {row.active.未設定 > 0 ? `・雇用形態 未設定 ${row.active.未設定}` : ""}
          </p>
          {row.planned.未設定 > 0 && <p>採用予定の雇用形態 未設定 {row.planned.未設定}人（あとには入れていない）</p>}
          {people && people.length > 0 && (
            <p data-testid="recruit-people">
              在籍の人: {people.map((p) => `${p.name}（${p.employment || "雇用形態 未設定"}）`).join("、")}
            </p>
          )}
          <p>採用予定の内訳: <StageList map={row.plannedByStage} /></p>
          <p>選考中の内訳: <StageList map={row.selectingByStage} /></p>
          <p>内定未契約 <Num n={row.naitei} /></p>
          <p>終了など: <StageList map={row.other} /></p>
          <p>あと＝理想−在籍−採用予定。マイナスは 0。理想が空の店には%を付けない。</p>
        </div>
      </details>
    </div>
  );
}

export default function Recruit() {
  const s = useMemo(() => summarizeRecruit(SNAPSHOT, STORE_MASTER.map((m) => m.name)), []);
  const people = useMemo(() => peopleByStore(SNAPSHOT), []);
  const mismatch = peopleMismatch(SNAPSHOT);
  const slotMap = useMemo(() => attachSlots(s.stores, STORE_MASTER), [s]);
  const totalSlots = useMemo(() => sumSlots(s.stores.map((r) => slotMap.get(r.store)!)), [s, slotMap]);
  const groups = useMemo(
    () => partitionRecruitMeters(s.stores.map((row) => ({ store: row.store, slots: slotMap.get(row.store)! })), UNDECIDED),
    [s.stores, slotMap],
  );
  const [modal, dispatch] = useReducer(recruitModalReducer, CLOSED_RECRUIT_MODAL);
  const t = s.total;
  const gap = t.activeNotOnDashboard;
  const ended = s.byStage.filter((x) => x.group === "ended" || x.group === "blank" || x.group === "unknown");
  const byName = useMemo(() => new Map(s.stores.map((r) => [r.store, r])), [s.stores]);
  const openStore = (store: string) => dispatch({ type: "open", store });
  const selected = modal.store ? byName.get(modal.store) : undefined;
  const selectedSlots = modal.store ? slotMap.get(modal.store) : undefined;
  const short = shortStoreCount(groups);
  const undecidedCount = groups.undecided?.store ? (byName.get(groups.undecided.store)?.rowTotal ?? 0) : 0;

  return (
    <DashboardLayout breadcrumbs={[{ label: "採用" }]}>
      <div
        className="space-y-5"
        data-testid="verify-recruit-root"
        data-verify-synced={SNAPSHOT.syncedAt}
        data-verify-rows={String(s.rowCount)}
        data-verify-counted={String(s.counted)}
        data-verify-ended={[s.byGroup.ended, s.byGroup.blank, s.byGroup.unknown].join("/")}
        data-verify-stages={s.byStage.map((x) => `${x.stage || "空"}:${x.count}`).join(",")}
        data-verify-gap={String(gap)}
        data-verify-people={mismatch === null ? "" : String(mismatch)}
        data-verify-review-pending={String(SNAPSHOT.reviewPending ?? 0)}
      >
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-foreground">
            <UserPlus className="h-5 w-5 text-primary" />
            採用
            <span className="ml-auto text-xs font-normal tabular-nums whitespace-nowrap text-muted-foreground">
              {formatJstShort(SNAPSHOT.syncedAt)} 時点
            </span>
          </h1>
          <p className="mt-2 text-sm text-foreground">
            不足 {short}店・残り 社員{formatRemaining(totalSlots.remaining.社員)}・パート{formatRemaining(totalSlots.remaining.パート)}
          </p>
          <p className="text-xs text-muted-foreground" data-testid="recruit-review-pending">
            TimeRex登録後2か月・確認待ち {SNAPSHOT.reviewPending ?? 0}人
          </p>
        </div>

        {mismatch !== null && mismatch !== 0 && (
          <p className="text-xs text-red-700" data-testid="recruit-people-mismatch">
            名前の人数が件数と {mismatch > 0 ? `${mismatch}人多い` : `${-mismatch}人少ない`}です（写しを確認してください）
          </p>
        )}
        {gap > 0 && (
          <p className="text-xs text-amber-800" data-testid="recruit-gap">
            スタッフ一覧（ダッシュボード対象）との差 {gap}人（理由を確認中）
          </p>
        )}

        <section aria-label="店舗のそろい具合">
          {groups.partial.map((item) => {
            const row = byName.get(item.store);
            if (!row) return null;
            return <MeterButton key={item.store} row={row} slots={item.slots} percent={item.percent} onOpen={openStore} />;
          })}
          {groups.full.length > 0 && (
            <details className="group border-t border-border/40">
              <summary className="flex min-h-12 cursor-pointer list-none items-start gap-1.5 py-3 text-sm [&::-webkit-details-marker]:hidden">
                <Chevron />
                <span className="min-w-0 whitespace-normal break-words">
                  100%の店 {groups.full.length}（{groups.full.map((s) => s.store).join("・")}）
                </span>
              </summary>
              <div className="pb-2 pl-4">
                {groups.full.map((item) => {
                  const row = byName.get(item.store);
                  if (!row) return null;
                  return <MeterButton key={item.store} row={row} slots={item.slots} percent={100} onOpen={openStore} />;
                })}
              </div>
            </details>
          )}
        </section>

        <section className="space-y-2 text-sm" aria-label="席数が未設定の店">
          <p className="font-medium">席数が未設定</p>
          <p className="whitespace-normal break-words text-muted-foreground">
            {groups.unset.length ? groups.unset.map((s) => s.store).join("・") : "なし"}
          </p>
          {groups.unset.map((item) => {
            const row = byName.get(item.store);
            if (!row) return null;
            return <span key={item.store} className="sr-only" {...verifyAttrs(row, item.slots)} />;
          })}
          <p>
            店舗が決まっていない人 {undecidedCount}人
          </p>
          {groups.undecided && byName.get(groups.undecided.store) && (
            <span className="sr-only" {...verifyAttrs(byName.get(groups.undecided.store)!, groups.undecided.slots)} />
          )}
        </section>

        <span className="sr-only" {...verifyAttrs(t, totalSlots, true)} />

        <details className="group rounded-2xl border border-border/60 bg-white/70 px-4 shadow-sm">
          <summary className="flex min-h-12 cursor-pointer list-none items-center gap-1.5 text-sm font-bold [&::-webkit-details-marker]:hidden">
            <Chevron />
            辞退・お断り・退職・自然辞退など
            <span className="text-xs font-medium text-muted-foreground tabular-nums">{s.byGroup.ended + s.byGroup.blank + s.byGroup.unknown}件</span>
          </summary>
          <div className="pb-3 pl-5 text-xs">
            {ended.map((x) => (
              <span key={x.stage} className={`mr-3 whitespace-nowrap ${x.group === "unknown" && x.count > 0 ? "text-red-700" : ""}`}>
                {x.stage || "採用・在籍が空"} <Num n={x.count} />
              </span>
            ))}
          </div>
        </details>

        <details className="group rounded-2xl border border-border/60 bg-white/70 px-4 shadow-sm">
          <summary className="flex min-h-12 cursor-pointer list-none items-center gap-1.5 text-sm font-bold [&::-webkit-details-marker]:hidden">
            <Chevron />
            数え方と全選択肢
          </summary>
          <div className="space-y-2 pb-4 pl-5 text-xs">
            <p>
              Notion「全スタッフ一覧」の{s.rowCount}行を、どれか1つの区分に1回ずつ数えています（合計 {s.counted}
              {s.counted === s.rowCount ? "・一致" : "・不一致"}）。名前は {NAME_STAGES.join("・")} の人だけ、店の窓を開いたときに出します。
            </p>
            <p>そろい具合は（理想−あと）÷理想。あとは残りと同じで、マイナスは 0。100%の店は1行にまとめます。理想が無い店には%を付けません。</p>
            <p>在籍＝入社済。採用予定＝入社前・仮入社・内定済み契約完了。選考中＝事前ヒアリング待ち・済み・見学待ち・面接予定・空き待ち・内定済み未契約。終了＝辞退・お断り・退職・自然辞退。</p>
            <p>「TimeRex登録後2か月・確認待ち」は、事前ヒアリング日時があり、その日の Asia/Tokyo の日付＋2暦月を迎えても待ち／済みのままの人数です。名前とページIDは出しません。</p>
            <p>内定済み未契約は、採用・在籍か旧列「採用ステータス」のどちらかがこの値の人です（在籍 {s.naiteiByGroup.active}・採用予定 {s.naiteiByGroup.planned}・選考中 {s.naiteiByGroup.selecting}）。</p>
            <div>
              <p className="font-medium">採用・在籍</p>
              {s.byStage.map((x) => (
                <span key={x.stage} className="mr-3 whitespace-nowrap">
                  {x.stage || "空"} <Num n={x.count} /> <span className="text-muted-foreground">（{GROUP_LABEL[x.group]}）</span>
                </span>
              ))}
            </div>
          </div>
        </details>

        <Dialog
          open={modal.open}
          onOpenChange={(open) => {
            if (!open) dispatch({ type: "close" });
          }}
        >
          <DialogContent
            className="max-h-[85vh] overflow-y-auto"
            onEscapeKeyDown={() => dispatch({ type: "escape" })}
            onPointerDownOutside={() => dispatch({ type: "backdrop" })}
          >
            {selected && selectedSlots && (
              <>
                <DialogTitle className="pr-8 whitespace-normal break-words">{selected.store}</DialogTitle>
                <DialogDescription className="sr-only">{afterLine(selectedSlots)}</DialogDescription>
                <StoreModalBody row={selected} people={people.get(selected.store)} slots={selectedSlots} />
              </>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </DashboardLayout>
  );
}
