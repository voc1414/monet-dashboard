/**
 * Googleマップ（GBP）自動更新の院ごとの詳細。自動タスクタブの「Googleマップ（GBP）」から開く。
 * 2026-11-26 林さん：Gマップタブは分けず自動タスクタブにまとめる。
 * データソース: Notion「DB_monet GBP公開履歴」→ scripts/sync-gbp-history.mjs → data/gbpHistory.ts
 */
import { useMemo } from "react";
import { ExternalLink } from "lucide-react";
import { GBP_HISTORY } from "@/data/gbpHistory";
import { formatJst, isBeforeAuto, summarize, type StoreStatus } from "@/lib/gbpSummary";
import { displayStoreName } from "@/lib/recruitSummary";
import { TASK_LOG_SYNCED_AT } from "@/data/taskLog";
import type { Lamp } from "@/lib/taskSummary";
import { Label } from "@/components/StatusLabel";

const ROW: Record<Lamp, string> = { green: "", gray: "", yellow: "bg-amber-50 text-amber-800", red: "bg-red-50 text-red-700" };
const TEXT: Record<Lamp, string> = { green: "text-emerald-600", gray: "text-muted-foreground", yellow: "text-amber-800", red: "text-red-700" };
const DOT: Record<Lamp, string> = { green: "bg-emerald-500", gray: "bg-slate-300", yellow: "bg-amber-400", red: "bg-red-500" };

/** 文字の色：ランプ（遅れの日数）が緑でも、1日以内の遅れ・停止・エラーは文字で知らせる */
function tone(s: StoreStatus): string {
  if (s.lamp !== "green") return TEXT[s.lamp];
  if (s.problem) return "text-red-700";
  if (s.lateDays !== undefined) return "text-amber-700";
  return TEXT.green;
}

/** 理由文の「 — 」区切りを1区切り1行で出す（自動タスク側と同じ。短い切れ端が1〜2文字で次の行に落ちないように） */
function Reason({ text }: { text: string }) {
  return (
    <>
      {text.split(" — ").map((t, i) => (
        <span key={i} className="block [word-break:auto-phrase] [overflow-wrap:anywhere] [text-wrap:pretty]">
          {t}
        </span>
      ))}
    </>
  );
}

function Dot({ lamp }: { lamp: Lamp }) {
  return <span className={`inline-block h-2.5 w-2.5 flex-none rounded-full ${DOT[lamp]}`} aria-hidden />;
}

export default function GbpDetail() {
  // 自動タスクと同じ時点（取り込んだ時刻）で判定する
  const status = useMemo(() => summarize(GBP_HISTORY, new Date(TASK_LOG_SYNCED_AT)), []);
  const recent = useMemo(
    () => [...GBP_HISTORY].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 40),
    [],
  );
  const red = status.filter((s) => s.lamp === "red").length;
  const yellow = status.filter((s) => s.lamp === "yellow").length;
  const soft = status.filter((s) => s.lamp === "green" && s.lateDays !== undefined && !s.problem).length;
  const failed = status.filter((s) => s.lamp === "green" && s.problem).length;
  const storeSummary = [red && `3日以上の遅れ ${red}院`, yellow && `2日以上の遅れ ${yellow}院`, failed && `失敗 ${failed}院`, soft && `1日以内の遅れ ${soft}院`].filter(Boolean).join(" ／ ");

  return (
    <div className="space-y-6">
      <p className="text-xs text-muted-foreground [word-break:auto-phrase] [text-wrap:pretty]">
        {"月・木 10:00 に最新情報と写真を自動公開。予定日より2日以上公開が無いと黄、3日以上で赤になります。"}
      </p>
    <section className="rounded-2xl border border-border/60 bg-white/70 p-4 shadow-sm">
      <h3 className="mb-3 text-sm font-bold text-foreground">
        院ごとの状況
        {storeSummary && (
        <span className={`block whitespace-nowrap text-xs sm:ml-2 sm:inline-block ${red || failed ? "text-red-600" : "text-amber-700"}`}>
          {storeSummary}
        </span>
        )}
      </h3>
      <ul className="space-y-2 lg:hidden" data-testid="gbp-status-cards">
        {status.map((s, i) => (
          <li key={s.store} className={`rounded-xl border border-border/40 p-3 text-xs ${ROW[s.lamp]}`} data-testid="verify-gbp-row" data-verify-slot={String(i + 1).padStart(2, "0")} data-verify-posts={String(s.posts)} data-verify-photos={String(s.photos)} data-verify-last-post={s.lastPost ?? ""} data-verify-last-photo={s.lastPhoto ?? ""} data-verify-state={s.label}>
            <div className="flex flex-wrap items-center gap-x-2">
              <Dot lamp={s.lamp} />
              <span className="text-sm font-bold whitespace-nowrap" data-testid="verify-gbp-store" data-verify-lamp={s.lamp}>{s.store}</span>
              <span className={`ml-auto font-medium [word-break:auto-phrase] ${tone(s)}`}><Label text={s.label} /></span>
            </div>
            {s.problem?.reason && <div className="mt-1 opacity-80"><Reason text={s.problem.reason} /></div>}
            <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
              <dt className="text-muted-foreground">最後の投稿</dt>
              <dd className="tabular-nums"><span className="whitespace-nowrap">{formatJst(s.lastPost)}</span><span className="whitespace-nowrap">（{s.posts}件）</span></dd>
              <dt className="text-muted-foreground">最後の写真</dt>
              <dd className="tabular-nums"><span className="whitespace-nowrap">{formatJst(s.lastPhoto)}</span><span className="whitespace-nowrap">（{s.photos}件）</span></dd>
            </dl>
          </li>
        ))}
      </ul>
      <div className="hidden overflow-x-auto lg:block">
        <table className="w-full text-sm" data-testid="gbp-status">
          <thead>
            <tr className="text-left text-xs text-muted-foreground">
              <th className="py-1.5 pr-3 font-medium whitespace-nowrap">院</th>
              <th className="py-1.5 pr-3 font-medium whitespace-nowrap">最後の投稿</th>
              <th className="py-1.5 pr-3 font-medium whitespace-nowrap">最後の写真</th>
              <th className="py-1.5 pr-3 font-medium whitespace-nowrap text-right">投稿数</th>
              <th className="py-1.5 pr-3 font-medium whitespace-nowrap text-right">写真数</th>
              <th className="py-1.5 font-medium whitespace-nowrap">状態</th>
            </tr>
          </thead>
          <tbody>
            {status.map((s, i) => (
              <tr key={s.store} className={`border-t border-border/40 ${ROW[s.lamp]}`} data-testid="verify-gbp-row" data-verify-slot={String(i + 1).padStart(2, "0")} data-verify-posts={String(s.posts)} data-verify-photos={String(s.photos)} data-verify-last-post={s.lastPost ?? ""} data-verify-last-photo={s.lastPhoto ?? ""} data-verify-state={s.label}>
                <td className="py-1.5 pr-3 font-medium whitespace-nowrap">
                  <span className="inline-flex items-center gap-2" data-testid="verify-gbp-store" data-verify-lamp={s.lamp}>
                    <Dot lamp={s.lamp} />
                    {s.store}
                  </span>
                </td>
                <td className="py-1.5 pr-3 whitespace-nowrap tabular-nums">{formatJst(s.lastPost)}</td>
                <td className="py-1.5 pr-3 whitespace-nowrap tabular-nums">{formatJst(s.lastPhoto)}</td>
                <td className="py-1.5 pr-3 text-right tabular-nums">{s.posts}</td>
                <td className="py-1.5 pr-3 text-right tabular-nums">{s.photos}</td>
                <td className="py-1.5 text-xs">
                  <span className={tone(s)}><Label text={s.label} /></span>
                  {s.problem?.reason && <div className="text-[11px] opacity-80"><Reason text={s.problem.reason} /></div>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>

    <section className="space-y-3">
      <h3 className="text-sm font-bold text-foreground">最近の公開・停止</h3>
      {recent.length === 0 && <p className="text-sm text-muted-foreground">まだ記録がありません。</p>}
      <div className="grid gap-3 md:grid-cols-2">
        {recent.map((e, i) => (
          <article
            key={`${e.at}-${e.store}-${e.kind}-${i}`}
            className={`rounded-2xl border p-4 shadow-sm ${e.result === "公開" ? "border-border/60 bg-white/70" : "border-red-200 bg-red-50"}`}
          >
            <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
              <span className="font-bold text-foreground">{displayStoreName(e.store)}</span>
              <span className="rounded bg-muted px-1.5 py-0.5">{e.kind}</span>
              <span className={e.result === "公開" ? "text-emerald-600" : "text-red-600"}>{e.result}</span>
              {isBeforeAuto(e) && <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-800">自動公開前のテスト</span>}
              <span className="text-muted-foreground tabular-nums">{formatJst(e.at)}</span>
              {e.link && (
                <a href={e.link} target="_blank" rel="noreferrer" className="ml-auto inline-flex min-h-[44px] items-center gap-1 px-1 text-primary">
                  Googleで見る <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
            <div className="flex gap-3">
              {e.photoUrl && (
                <img src={e.photoUrl} alt="" loading="lazy" className="h-24 w-24 flex-none rounded-lg object-cover" />
              )}
              <div className="min-w-0 text-sm">
                {e.theme && <div className="mb-1 text-xs text-muted-foreground">{e.theme}</div>}
                {e.text && (
                  // 長い投稿本文は普通の和文の改行。写真の説明など短い文は単語の途中で割らない
                  <p className={`whitespace-pre-wrap break-words line-clamp-6 ${e.kind === "写真" || e.text.length <= 40 ? "[word-break:auto-phrase]" : ""}`}>{e.text}</p>
                )}
                {e.reason && <p className={`text-xs ${e.result === "公開" ? "text-muted-foreground" : "text-red-700"}`}><Reason text={e.reason} /></p>}
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
    </div>
  );
}
