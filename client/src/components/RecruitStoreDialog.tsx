/**
 * 採用の店の詳細窓。採用画面と開店タイムラインで同じ部品を使う。
 * 閉じるのは ×・背景タップ・Esc。別ページへは行かない。
 *
 * 2026-11-30 林さん「【在籍の内訳】正社員 0 時短 0 日短 1 などにして各項目をわかりやすくする。
 * 【】の部分は黒背景白文字にして」「採用前の人はフェーズまでだす」「各フェーズの名前まで出す」。
 * 見出し（黒背景・白文字）の下に1行1項目で並べる。畳みは使わず最初から全部見せる。
 * 人数0の行は出さず、見出しの下が全部0なら見出しごと出さない（2026-11-30 林さん「あと0名のところは非表示で」。席数・理想は残す）。
 * 数え方は recruitSummary.ts の区分のまま（表示だけ）。「終了など」にまとまっていた値を、
 * 数えていない人（入社前など）と終了（お断り・辞退・自然辞退・退職）に表示の上で分けるだけ。
 */
import type { ReactNode } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { RecruitIdealEditor } from "@/components/RecruitIdealEditor";
import { formatRemaining, HEADCOUNT_RATES, type StoreSlots } from "@/lib/recruitHeadcount";
import type { IdealValues } from "@/lib/idealSync";
import { STAGE_GROUP, UNDECIDED, type RecruitPerson, type StoreRow } from "@/lib/recruitSummary";

/** 選考中のフェーズ（選考の進む順。STAGE_GROUP の並びのまま） */
const SELECTING_STAGES = Object.keys(STAGE_GROUP).filter((k) => STAGE_GROUP[k] === "selecting");
/** 採用予定のフェーズ（今は仮入社だけ） */
const PLANNED_STAGES = Object.keys(STAGE_GROUP).filter((k) => STAGE_GROUP[k] === "planned");
/** 終了として見せる値（1人以上の値だけ出す） */
const ENDED_STAGES = ["お断り", "辞退", "自然辞退", "退職"];
/** 数えていない人として見せる値（1人以上の値だけ出す）。空・未分類の値も1人以上なら足す */
const NOT_COUNTED_STAGES = ["入社前", "内定済み契約完了"];

function Heading({ children }: { children: ReactNode }) {
  return (
    <h3 className="rounded-md bg-black px-2.5 py-1 text-sm font-bold text-white" data-testid="recruit-detail-heading">
      【{children}】
    </h3>
  );
}

function Line({ label, value, sub }: { label: ReactNode; value: ReactNode; sub?: boolean }) {
  return (
    <li className={`flex items-baseline justify-between gap-3 ${sub ? "text-xs text-muted-foreground" : "text-sm"}`}>
      <span className="min-w-0 whitespace-normal break-words">{label}</span>
      <span className="shrink-0 tabular-nums">{value}</span>
    </li>
  );
}

function Count({ n }: { n: number }) {
  return <span className={n === 0 ? "text-muted-foreground/60" : "font-medium"}>{n}名</span>;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-1.5" aria-label={title}>
      <Heading>{title}</Heading>
      <ul className="space-y-1 px-1">{children}</ul>
    </section>
  );
}

function Note({ children }: { children: ReactNode }) {
  return <li className="text-xs text-muted-foreground">{children}</li>;
}

/** 理想の1行。手入力は「（Notionで設定）」、自動は式、席数も無ければ未設定 */
export function idealText(value: number | null, source: StoreSlots["idealSource"]["社員"], seats: number | null, rate: number): string {
  if (value === null || source === "unset") return "未設定";
  if (source === "manual") return `${value}名（Notionで設定）`;
  const ceil = Number.isInteger(rate) ? "" : "、切り上げ";
  return `${value}名（席数${seats ?? "未設定"}×${rate}${ceil}）`;
}

/** 編集欄の初期値。自動・未設定は null（見た目の人数はそのまま） */
export function idealEditorValues(slots: StoreSlots): IdealValues {
  return {
    seats: slots.seats,
    idealStaff: slots.idealSource.社員 === "manual" ? slots.ideal.社員 : null,
    idealPart: slots.idealSource.パート === "manual" ? slots.ideal.パート : null,
  };
}

function afterLine(slots: StoreSlots): string {
  return `あと 社員${formatRemaining(slots.remaining.社員)}・パート${formatRemaining(slots.remaining.パート)}`;
}

/** 窓の中身（テストで描画するため Dialog と分ける） */
export function RecruitStoreDetail({
  row,
  slots,
  people,
}: {
  row: StoreRow;
  slots: StoreSlots;
  people?: RecruitPerson[];
}) {
  const selectingTotal = SELECTING_STAGES.reduce((a, k) => a + (row.selectingByStage[k] ?? 0), 0);
  // 終了・数えていない人は row.other（終了・空・未分類）を表示の上で分けるだけ。どちらにも無い値は数えていない人へ
  const otherKeys = Object.keys(row.other).filter((k) => (row.other[k] ?? 0) > 0);
  const extraNotCounted = otherKeys.filter((k) => !ENDED_STAGES.includes(k) && !NOT_COUNTED_STAGES.includes(k));
  // 2026-11-30 林さん「あと0名のところは非表示で」: 人数0の行は出さない。見出しの下が全部0なら見出しごと出さない
  const pos = (n: number | undefined) => (n ?? 0) > 0;
  const activeLines = (
    [
      ["正社員", row.active.正社員],
      ["時短", row.active.時短],
      ["日短", row.active.日短],
      ["パート", row.active.パート],
      ["雇用形態 未設定", row.active.未設定],
    ] as const
  ).filter(([, n]) => n > 0);
  const plannedLines = PLANNED_STAGES.filter((k) => pos(row.plannedByStage[k]));
  const selectingLines = SELECTING_STAGES.filter((k) => pos(row.selectingByStage[k]));
  const notCountedLines = [...NOT_COUNTED_STAGES.filter((k) => pos(row.other[k])), ...extraNotCounted];
  const endedLines = ENDED_STAGES.filter((k) => pos(row.other[k]));
  // あと: 未設定（理想が無い）はそのまま出す。0（マイナスを0にした値も）は出さない
  const remainingLines = (
    [
      ["社員", slots.remaining.社員],
      ["パート", slots.remaining.パート],
    ] as const
  ).filter(([, n]) => n === null || (formatRemaining(n) !== "0"));
  const remainingLine = (n: number | null) => (n === null ? "未設定" : `${formatRemaining(n)}名`);
  const hasPeople = Boolean(people && people.length > 0);
  const plannedTotal = row.planned.社員 + row.planned.パート + row.planned.未設定;

  return (
    <div className="space-y-4" data-testid="recruit-detail">
      <Section title="席数">
        <Line label="席数" value={slots.seats === null ? "未設定" : `${slots.seats}席`} />
      </Section>

      <section className="space-y-1.5" aria-label="理想">
        <Heading>理想</Heading>
        <ul className="space-y-1 px-1">
          <Line label="社員" value={idealText(slots.ideal.社員, slots.idealSource.社員, slots.seats, HEADCOUNT_RATES.社員)} />
          <Line label="パート" value={idealText(slots.ideal.パート, slots.idealSource.パート, slots.seats, HEADCOUNT_RATES.パート)} />
        </ul>
        {row.store !== UNDECIDED && (
          <RecruitIdealEditor store={row.store} values={idealEditorValues(slots)} />
        )}
      </section>

      {activeLines.length > 0 && (
        <Section title="在籍の内訳">
          {activeLines.map(([label, n]) => (
            <Line key={label} label={label} value={<Count n={n} />} />
          ))}
          {row.active.社員 > 0 && <Line sub label="社員の計（正社員＋時短＋日短）" value={`${row.active.社員}名`} />}
        </Section>
      )}

      {hasPeople && (
        <Section title="在籍の人">
          <li data-testid="recruit-people">
            <ul className="space-y-1">
              {people!.map((p, i) => (
                <Line key={`${p.name}-${i}`} label={p.name} value={p.employment || "雇用形態 未設定"} />
              ))}
            </ul>
          </li>
        </Section>
      )}

      {(plannedLines.length > 0 || plannedTotal > 0) && (
        <Section title="採用予定">
          {plannedLines.map((k) => (
            <Line key={k} label={k} value={<Count n={row.plannedByStage[k] ?? 0} />} />
          ))}
          {row.planned.社員 > 0 && <Line sub label="うち社員" value={`${row.planned.社員}名`} />}
          {row.planned.パート > 0 && <Line sub label="うちパート" value={`${row.planned.パート}名`} />}
          {row.planned.未設定 > 0 && <Line sub label="うち雇用形態 未設定（あとには入れていない）" value={`${row.planned.未設定}名`} />}
        </Section>
      )}

      {selectingLines.length > 0 && (
        <Section title="選考中（フェーズ別）">
          {selectingLines.map((k) => (
            <Line key={k} label={k} value={<Count n={row.selectingByStage[k] ?? 0} />} />
          ))}
          <Line sub label="選考中の計" value={`${selectingTotal}名`} />
        </Section>
      )}

      {row.naitei > 0 && (
        <Section title="内定未契約">
          <Line label="内定済み未契約" value={<Count n={row.naitei} />} />
          <Note>採用・在籍か旧列「採用ステータス」が内定済み未契約の人。採用予定・選考中と重なって数えます</Note>
        </Section>
      )}

      {remainingLines.length > 0 && (
        <Section title="あと">
          {remainingLines.map(([label, n]) => (
            <Line key={label} label={label} value={remainingLine(n)} />
          ))}
          <Note>理想−在籍−採用予定。マイナスは0</Note>
        </Section>
      )}

      {notCountedLines.length > 0 && (
        <Section title="数えていない人">
          {notCountedLines.map((k) => (
            <Line key={k || "空"} label={k || "採用・在籍が空"} value={<Count n={row.other[k] ?? 0} />} />
          ))}
          <Note>在籍・採用予定・選考中のどれにも数えていない人</Note>
        </Section>
      )}

      {endedLines.length > 0 && (
        <Section title="終了">
          {endedLines.map((k) => (
            <Line key={k} label={k} value={<Count n={row.other[k] ?? 0} />} />
          ))}
        </Section>
      )}
    </div>
  );
}

export function RecruitStoreDialog({
  open,
  row,
  slots,
  people,
  onClose,
  onEscape,
  onBackdrop,
}: {
  open: boolean;
  row: StoreRow | undefined;
  slots: StoreSlots | undefined;
  people?: RecruitPerson[];
  onClose: () => void;
  onEscape: () => void;
  onBackdrop: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <DialogContent
        className="max-h-[85vh] overflow-y-auto"
        onEscapeKeyDown={() => onEscape()}
        onPointerDownOutside={() => onBackdrop()}
      >
        {row && slots && (
          <>
            <DialogTitle className="pr-8 whitespace-normal break-words">{row.store}</DialogTitle>
            <DialogDescription className="sr-only">{afterLine(slots)}</DialogDescription>
            <RecruitStoreDetail row={row} slots={slots} people={people} />
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
