/**
 * Page: 採用（管理者向けビルドだけ）
 * 2026-11-29 林さん「採用状況を可視化したい。店舗が増えてどの店舗が何人社員やパートがいて、何人採用予定なのか？」
 * データソース: Notion「全スタッフ一覧」→ scripts/sync-recruit-summary.mjs → data/recruitSummary.json（件数＋在籍の人の名前）
 * 区分の決め方・店舗の決め方・「内定済み未契約」の扱いは lib/recruitSummary.ts の冒頭。
 * 店舗の行に 席数・理想・在籍・採用予定・残り を並べる。内訳と在籍の人の名前はタップで開く。
 * TimeRex登録後2か月・確認待ちは件数だけ出す（名前・ページIDは出さない）。
 * 名前を出す区分は data/recruitNameStages.json（今は入社済だけ。応募者の名前は出さない）。
 * 理想・残り枠は lib/recruitHeadcount.ts（係数は data/recruitHeadcount.json）。
 */
import { useMemo } from "react";
import { ChevronRight, UserPlus } from "lucide-react";
import DashboardLayout from "@/components/DashboardLayout";
import { STORE_MASTER } from "@/data/storeMaster";
import snapshotJson from "@/data/recruitSummary.json";
import { formatJstShort } from "@/lib/taskSummary";
import {
  attachSlots,
  clampRemaining,
  formatRemaining,
  formatSeat,
  formatSlot,
  hasOpenSlot,
  sumSlots,
  verifySlotKeys,
  type StoreSlots,
} from "@/lib/recruitHeadcount";
import {
  GROUP_LABEL,
  NAME_STAGES,
  peopleByStore,
  peopleMismatch,
  summarizeRecruit,
  verifyKeys,
  type EmpCount,
  type RecruitPerson,
  type RecruitSnapshot,
  type StoreRow,
} from "@/lib/recruitSummary";

const SNAPSHOT = snapshotJson as RecruitSnapshot;

function Num({ n, muted }: { n: number; muted?: boolean }) {
  return <span className={`tabular-nums ${n === 0 || muted ? "text-muted-foreground/60" : ""}`}>{n}</span>;
}

function Chevron() {
  return <ChevronRight className="h-3.5 w-3.5 flex-none text-muted-foreground transition-transform group-open:rotate-90" aria-hidden />;
}

/** 社員の内訳（正社員・時短・日短）と未設定 */
function EmpLine({ label, e }: { label: string; e: EmpCount }) {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-0.5">
      <span className="w-16 flex-none text-muted-foreground">{label}</span>
      <span>計 <Num n={e.total} /></span>
      <span>社員 <Num n={e.社員} />（正社員 <Num n={e.正社員} />・時短 <Num n={e.時短} />・日短 <Num n={e.日短} />）</span>
      <span>パート <Num n={e.パート} /></span>
      {e.未設定 > 0 && <span className="text-amber-700">雇用形態 未設定 {e.未設定}</span>}
    </div>
  );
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

/** 在籍の人の名前（雇用形態）。店舗の行を開いたときだけ描く */
function PeopleLine({ people }: { people: RecruitPerson[] }) {
  return (
    <div className="flex gap-x-3" data-testid="recruit-people">
      <span className="w-16 flex-none text-muted-foreground">在籍の人</span>
      <span className="min-w-0">
        {people.map((p, i) => (
          <span key={`${p.name}-${i}`} className="mr-3 inline-block whitespace-nowrap">
            {p.name}
            <span className="text-muted-foreground">（{p.employment || "雇用形態 未設定"}）</span>
          </span>
        ))}
      </span>
    </div>
  );
}

function SlotLine({ label, staff, part, source, remain }: { label: string; staff: number | null; part: number | null; source?: StoreSlots["idealSource"]; remain?: boolean }) {
  const srcLabel = (s: StoreSlots["idealSource"]["社員"]) => (s === "manual" ? "手入力" : s === "auto" ? "自動" : "未設定");
  const fmt = remain ? formatRemaining : formatSlot;
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-0.5">
      <span className="w-16 flex-none text-muted-foreground">{label}</span>
      <span>社員 {fmt(staff)}{source ? `（${srcLabel(source.社員)}）` : ""}</span>
      <span>パート {fmt(part)}{source ? `（${srcLabel(source.パート)}）` : ""}</span>
    </div>
  );
}

function StoreDetailBody({ row, people, slots }: { row: StoreRow; people?: RecruitPerson[]; slots: StoreSlots }) {
  return (
    <div className="space-y-1.5 pb-3 pl-5 text-xs">
      <div className="flex gap-x-3">
        <span className="w-16 flex-none text-muted-foreground">席数</span>
        <span>{formatSeat(slots.seats)}</span>
      </div>
      <SlotLine label="理想" staff={slots.ideal.社員} part={slots.ideal.パート} source={slots.idealSource} />
      <EmpLine label="在籍" e={row.active} />
      {people && people.length > 0 && <PeopleLine people={people} />}
      <EmpLine label="採用予定" e={row.planned} />
      <SlotLine label="残り" staff={slots.remaining.社員} part={slots.remaining.パート} remain />
      <div className="flex gap-x-3">
        <span className="w-16 flex-none text-muted-foreground">採用予定</span>
        <span><StageList map={row.plannedByStage} /></span>
      </div>
      <div className="flex gap-x-3">
        <span className="w-16 flex-none text-muted-foreground">選考中</span>
        <span><StageList map={row.selectingByStage} /></span>
      </div>
      <div className="flex gap-x-3">
        <span className="w-16 flex-none text-muted-foreground">内定未契約</span>
        <span><Num n={row.naitei} /></span>
      </div>
      <div className="flex gap-x-3">
        <span className="w-16 flex-none text-muted-foreground">終了など</span>
        <span><StageList map={row.other} /></span>
      </div>
    </div>
  );
}

const GRID = "grid grid-cols-[minmax(0,1.15fr)_3.2rem_repeat(4,minmax(3.4rem,1fr))] items-center gap-x-1 sm:grid-cols-[minmax(0,1.2fr)_3.5rem_repeat(4,minmax(4.6rem,1fr))]";

function Pair({ staff, part, kind }: { staff: number | null; part: number | null; kind?: "remain" }) {
  const shown = (n: number | null) => (kind === "remain" ? clampRemaining(n) : n);
  const cls = (n: number | null) => {
    if (n === null) return "text-muted-foreground";
    if (kind === "remain" && n > 0) return "font-semibold text-emerald-800";
    if (n === 0) return "text-muted-foreground/60";
    return "";
  };
  const s = shown(staff);
  const p = shown(part);
  if (s === null && p === null) {
    return <span className="block whitespace-nowrap text-right text-xs text-muted-foreground sm:text-sm">未設定</span>;
  }
  return (
    <span className="block whitespace-nowrap text-right text-xs leading-tight tabular-nums sm:text-sm">
      <span className={cls(s)}>{kind === "remain" ? formatRemaining(s) : formatSlot(s)}</span>
      <span className="text-muted-foreground/50"> / </span>
      <span className={cls(p)}>{kind === "remain" ? formatRemaining(p) : formatSlot(p)}</span>
    </span>
  );
}

function StoreLine({
  row,
  slots,
  total,
  people,
}: {
  row: StoreRow;
  slots: StoreSlots;
  total?: boolean;
  people?: RecruitPerson[];
}) {
  const k = verifyKeys(row);
  const sk = verifySlotKeys(slots);
  const open = hasOpenSlot(slots);
  const unsetNote = [
    row.active.未設定 > 0 ? `在籍の未設定 ${row.active.未設定}人` : "",
    row.planned.未設定 > 0 ? `採用予定の未設定 ${row.planned.未設定}人` : "",
  ].filter(Boolean);
  return (
    <details
      className={`group border-t border-border/40 ${total ? "bg-slate-50 font-bold" : ""} ${open && !total ? "bg-emerald-50/70" : ""}`}
      data-testid={total ? "verify-recruit-total" : "verify-recruit-row"}
      data-verify-store={row.store}
      data-verify-active={k.active}
      data-verify-planned={k.planned}
      data-verify-selecting={k.selecting}
      data-verify-naitei={k.naitei}
      data-verify-seats={sk.seats}
      data-verify-ideal={sk.ideal}
      data-verify-ideal-source={sk.idealSource}
      data-verify-remaining={sk.remaining}
    >
      <summary className={`${GRID} min-h-[48px] cursor-pointer list-none py-1.5 text-sm [&::-webkit-details-marker]:hidden`}>
        <span className="flex min-w-0 items-center gap-1">
          <Chevron />
          <span className="min-w-0">
            <span className="block truncate">{row.store}</span>
            {open && <span className="block text-[10px] font-medium leading-tight text-emerald-800">残りあり</span>}
            {unsetNote.length > 0 && <span className="block text-[10px] font-medium leading-tight text-amber-700">{unsetNote.join("・")}</span>}
          </span>
        </span>
        <span className={`whitespace-nowrap text-right text-xs tabular-nums sm:text-sm ${slots.seats === null ? "text-muted-foreground" : ""}`}>{formatSeat(slots.seats)}</span>
        <span>
          <Pair staff={slots.ideal.社員} part={slots.ideal.パート} />
          {slots.idealSource.社員 !== "unset" && (
            <span className="block text-right text-[10px] font-normal leading-tight text-muted-foreground">
              {slots.idealSource.社員 === "manual" || slots.idealSource.パート === "manual" ? "手入力" : "自動"}
            </span>
          )}
        </span>
        <Pair staff={row.active.社員} part={row.active.パート} />
        <Pair staff={row.planned.社員} part={row.planned.パート} />
        <Pair staff={slots.remaining.社員} part={slots.remaining.パート} kind="remain" />
      </summary>
      <StoreDetailBody row={row} people={people} slots={slots} />
    </details>
  );
}

export default function Recruit() {
  const s = useMemo(() => summarizeRecruit(SNAPSHOT, STORE_MASTER.map((m) => m.name)), []);
  const people = useMemo(() => peopleByStore(SNAPSHOT), []);
  const mismatch = peopleMismatch(SNAPSHOT);
  const slotMap = useMemo(() => attachSlots(s.stores, STORE_MASTER), [s]);
  const totalSlots = useMemo(() => sumSlots(s.stores.map((r) => slotMap.get(r.store)!)), [s, slotMap]);
  const t = s.total;
  const gap = t.activeNotOnDashboard;
  const ended = s.byStage.filter((x) => x.group === "ended" || x.group === "blank" || x.group === "unknown");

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
        </div>

        <section className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5" aria-label="全店の人数">
          <div className="rounded-2xl border border-border/60 bg-white/70 p-3 shadow-sm">
            <p className="text-xs text-muted-foreground">在籍</p>
            <p className="text-2xl font-bold tabular-nums">{t.active.total}<span className="ml-0.5 text-sm font-medium">人</span></p>
            <p className="text-xs tabular-nums text-muted-foreground">社員 {t.active.社員}・パート {t.active.パート}{t.active.未設定 > 0 ? `・未設定 ${t.active.未設定}人` : ""}</p>
          </div>
          <div className="rounded-2xl border border-border/60 bg-white/70 p-3 shadow-sm">
            <p className="text-xs text-muted-foreground">採用予定</p>
            <p className="text-2xl font-bold tabular-nums text-primary">{t.planned.total}<span className="ml-0.5 text-sm font-medium">人</span></p>
            <p className="text-xs tabular-nums text-muted-foreground">社員 {t.planned.社員}・パート {t.planned.パート}{t.planned.未設定 > 0 ? `・未設定 ${t.planned.未設定}人` : ""}</p>
          </div>
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-3 shadow-sm">
            <p className="text-xs text-emerald-900">残り枠</p>
            <p className="text-2xl font-bold tabular-nums text-emerald-900">
              {formatRemaining(totalSlots.remaining.社員 === null && totalSlots.remaining.パート === null ? null : (totalSlots.remaining.社員 ?? 0) + (totalSlots.remaining.パート ?? 0))}
              <span className="ml-0.5 text-sm font-medium">人</span>
            </p>
            <p className="text-xs tabular-nums text-emerald-900/80">社員 {formatRemaining(totalSlots.remaining.社員)}・パート {formatRemaining(totalSlots.remaining.パート)}</p>
          </div>
          <div className="rounded-2xl border border-border/60 bg-white/70 p-3 shadow-sm">
            <p className="text-xs text-muted-foreground">選考中</p>
            <p className="text-2xl font-bold tabular-nums">{t.selecting}<span className="ml-0.5 text-sm font-medium">人</span></p>
          </div>
          <div className="rounded-2xl border border-border/60 bg-white/70 p-3 shadow-sm">
            <p className="text-xs text-muted-foreground">内定済み未契約</p>
            <p className="text-2xl font-bold tabular-nums">{t.naitei}<span className="ml-0.5 text-sm font-medium">人</span></p>
          </div>
        </section>

        {mismatch !== null && mismatch !== 0 && (
          <p className="text-xs text-red-700 [word-break:auto-phrase]" data-testid="recruit-people-mismatch">
            名前の人数が件数と {mismatch > 0 ? `${mismatch}人多い` : `${-mismatch}人少ない`}です（写しを確認してください）
          </p>
        )}

        {gap > 0 && (
          <p className="text-xs text-amber-800 [word-break:auto-phrase]" data-testid="recruit-gap">
            スタッフ一覧（ダッシュボード対象）との差 {gap}人（理由を確認中）
          </p>
        )}

        <p className="text-xs text-muted-foreground [word-break:auto-phrase]" data-testid="recruit-review-pending">
          TimeRex登録後2か月・確認待ち {SNAPSHOT.reviewPending ?? 0}人
        </p>

        <section className="rounded-2xl border border-border/60 bg-white/70 px-3 pb-1 pt-3 shadow-sm sm:px-4">
          <h2 className="mb-1 text-sm font-bold text-foreground">店舗ごと</h2>
          <p className="mb-2 text-[11px] text-muted-foreground">数字は 社員 / パート。残りがある店は緑。残りがマイナスの店は 0 と出す。全店合計の残りは、足りない店だけを足した数です。理想の下の「自動」は席数×係数、「手入力」は店舗マスタの値です。</p>
          <div className={`${GRID} pb-1 text-[11px] leading-tight text-muted-foreground`}>
            <span className="pl-[18px]">店舗</span>
            <span className="text-right">席</span>
            <span className="text-right">理想<br />社員 / パ</span>
            <span className="text-right">在籍<br />社員 / パ</span>
            <span className="text-right">予定<br />社員 / パ</span>
            <span className="text-right">残り<br />社員 / パ</span>
          </div>
          {s.stores.map((row) => (
            <StoreLine key={row.store} row={row} slots={slotMap.get(row.store)!} people={people.get(row.store)} />
          ))}
          <StoreLine row={t} slots={totalSlots} total />
        </section>

        <details className="group rounded-2xl border border-border/60 bg-white/70 px-4 shadow-sm">
          <summary className="flex min-h-[48px] cursor-pointer list-none items-center gap-1.5 text-sm font-bold text-foreground [&::-webkit-details-marker]:hidden">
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
          <summary className="flex min-h-[48px] cursor-pointer list-none items-center gap-1.5 text-sm font-bold text-foreground [&::-webkit-details-marker]:hidden">
            <Chevron />
            数え方と全選択肢
          </summary>
          <div className="space-y-2 pb-4 pl-5 text-xs [word-break:auto-phrase] [text-wrap:pretty]">
            <p>
              Notion「全スタッフ一覧」の{s.rowCount}行を、どれか1つの区分に1回ずつ数えています（合計 {s.counted}
              {s.counted === s.rowCount ? "・一致" : "・不一致"}）。名前は {NAME_STAGES.join("・")} の人だけ取り込み、店舗の行を開いたときに出します（応募者の名前は取り込んでいません）。
            </p>
            <p>在籍＝入社済。採用予定＝入社前・仮入社・内定済み契約完了。選考中＝事前ヒアリング待ち・済み・見学待ち・面接予定・空き待ち・内定済み未契約。終了＝辞退・お断り・退職・自然辞退。社員＝正社員・時短・日短（A/Bを含む）。</p>
            <p>「TimeRex登録後2か月・確認待ち」は、事前ヒアリング日時（TimeRex登録）があり、その日の Asia/Tokyo の日付＋2暦月を迎えても採用・在籍が事前ヒアリング待ち／済みのままの人数です（同期とGASの②と同じ判定）。名前とページIDは出しません。日時が空で申込日だけの人は、この件数に入れません。</p>
            <p>店舗が空の人は希望店舗の行に、どちらも空か希望店舗が「その他」の人は「店舗未定」に入れています。</p>
            <p>
              席数と理想の手入力は Notion の店舗一覧から写しています。理想が空の店は、席数×係数（1席あたり社員1・パート0.5、切り上げ。係数は設定ファイル）で出します。残り＝理想−在籍−採用予定（雇用形態が未設定の人は残りに入れず、横に出します）。席数が空の店は「未設定」と出し、0 にはしません。残りがマイナスの店は 0 と出します。全店合計の残りは、足りない店だけを足します。
            </p>
            <p>内定済み未契約は、採用・在籍か旧列「採用ステータス」のどちらかがこの値の人です（在籍・採用予定・選考中の人だけ。うち在籍 {s.naiteiByGroup.active}・採用予定 {s.naiteiByGroup.planned}・選考中 {s.naiteiByGroup.selecting}）。</p>
            <div>
              <p className="font-medium">採用・在籍</p>
              {s.byStage.map((x) => (
                <span key={x.stage} className="mr-3 whitespace-nowrap">
                  {x.stage || "空"} <Num n={x.count} /> <span className="text-muted-foreground">（{GROUP_LABEL[x.group]}）</span>
                </span>
              ))}
            </div>
            <div>
              <p className="font-medium">雇用形態</p>
              {s.byEmployment.map((x) => (
                <span key={x.employment} className="mr-3 whitespace-nowrap">
                  {x.employment || "空"} <Num n={x.count} />
                </span>
              ))}
            </div>
            {gap > 0 && (
              <p>
                スタッフ一覧に出るのは「ダッシュボード対象」にチェックのある人（{s.dashboardTarget.total}人＝入社済 {s.dashboardTarget.active}・退職 {s.dashboardTarget.retired}
                {s.dashboardTarget.other > 0 ? `・その他 ${s.dashboardTarget.other}` : ""}）です。入社済 {t.active.total}人のうち {gap}人はチェックが付いていません。
                店舗別: {s.stores.filter((r) => r.activeNotOnDashboard > 0).map((r) => `${r.store} ${r.activeNotOnDashboard}`).join("・")}
              </p>
            )}
          </div>
        </details>
      </div>
    </DashboardLayout>
  );
}
