/**
 * 採用の店の詳細窓。採用画面と開店タイムラインで同じ部品を使う。
 * 閉じるのは ×・背景タップ・Esc。別ページへは行かない。
 */
import { ChevronRight } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { formatRemaining, formatSeat, formatSlot, type StoreSlots } from "@/lib/recruitHeadcount";
import type { RecruitPerson, StoreRow } from "@/lib/recruitSummary";

function Num({ n }: { n: number }) {
  return <span className={`tabular-nums ${n === 0 ? "text-muted-foreground/60" : ""}`}>{n}</span>;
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

function afterLine(slots: StoreSlots): string {
  return `あと 社員${formatRemaining(slots.remaining.社員)}・パート${formatRemaining(slots.remaining.パート)}`;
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
  const src = (s: StoreSlots["idealSource"]["社員"]) => (s === "manual" ? "手入力" : s === "auto" ? "自動" : "未設定");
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
            <div className="space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3 text-xs font-medium text-muted-foreground">
                <span>社員</span>
                <span>パート</span>
              </div>
              {(
                [
                  ["理想", slots.ideal.社員, slots.ideal.パート, false],
                  ["在籍", row.active.社員, row.active.パート, false],
                  ["採用予定", row.planned.社員, row.planned.パート, false],
                  ["あと", slots.remaining.社員, slots.remaining.パート, true],
                ] as const
              ).map(([label, staff, part, remain]) => (
                <div key={label} className="grid grid-cols-[4.5rem_1fr_1fr] items-baseline gap-3 text-sm">
                  <span className="text-muted-foreground">{label}</span>
                  <span className="tabular-nums">{remain ? formatRemaining(staff) : formatSlot(staff)}</span>
                  <span className="tabular-nums">{remain ? formatRemaining(part) : formatSlot(part)}</span>
                </div>
              ))}
              <p>選考中 <span className="font-medium tabular-nums">{row.selecting}</span>人</p>
              <details className="group rounded-xl border border-border/60 px-3">
                <summary className="flex min-h-[48px] cursor-pointer list-none items-center gap-1.5 py-2 text-sm font-medium [&::-webkit-details-marker]:hidden">
                  <ChevronRight className="h-3.5 w-3.5 flex-none text-muted-foreground transition-transform group-open:rotate-90" aria-hidden />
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
                  <p>あと＝理想−在籍−採用予定。マイナスは 0。</p>
                </div>
              </details>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
