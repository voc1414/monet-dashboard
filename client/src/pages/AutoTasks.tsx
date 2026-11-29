/**
 * Page: monet 自動タスクの総合状況（管理者向けビルドだけ）
 * データソース：
 *   Notion「DB_monet 自動タスク実行記録」→ scripts/sync-task-log.mjs → data/taskLog.ts（毎日 8:30／21:30 取り込み）
 *   Notion「DB_monet GBP公開履歴」→ data/gbpHistory.ts（Googleマップタブと同じ写し）
 * 判定は写しを作った時刻（TASK_LOG_SYNCED_AT）を基準にする。理由は lib/taskSummary.ts の冒頭。
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Activity, ChevronRight } from "lucide-react";
import DashboardLayout from "@/components/DashboardLayout";
import GbpDetail from "@/components/GbpDetail";
import { Label } from "@/components/StatusLabel";
import { gbpTaskStatus, isBeforeAuto, summarize as summarizeStores } from "@/lib/gbpSummary";
import { useAdsData } from "@/hooks/useAdsData";
import { LINE_DROP_HINT, detectLineRegistrationDrops, formatLineDrop, jstToday } from "@/lib/lineDropWarning";
import { GBP_HISTORY } from "@/data/gbpHistory";
import { TASK_LOG, TASK_LOG_SYNCED_AT } from "@/data/taskLog";
import {
  formatJstShort,
  gbpRuns,
  headlineForTasks,
  statusDot,
  summarizeTasks,
  syncIsStale,
  type Lamp,
  type TaskStatus,
} from "@/lib/taskSummary";

const LAMP: Record<Lamp, { dot: string; row: string; text: string }> = {
  green: { dot: "bg-emerald-500", row: "", text: "text-emerald-700" },
  yellow: { dot: "bg-amber-400", row: "bg-amber-50", text: "text-amber-800" },
  red: { dot: "bg-red-500", row: "bg-red-50", text: "text-red-700" },
  gray: { dot: "bg-slate-300", row: "", text: "text-muted-foreground" },
};

/** 理由文の「 — 」区切りを1区切り1行で出す（短い切れ端が1〜2文字で次の行に落ちないように） */
function Reason({ text }: { text: string }) {
  return (
    <>
      {text.split(" — ").map((t, i) => (
        <span key={i} className="block [overflow-wrap:anywhere]">
          {t}
        </span>
      ))}
    </>
  );
}

const RANK: Record<Lamp, number> = { gray: 0, green: 1, yellow: 2, red: 3 };

/** 文字の色：ランプは遅れの日数で決まる（2日で黄・3日で赤）。直近がエラーで点だけ黄でも、ランプが緑のあいだ文字は赤のまま */
function tone(s: TaskStatus): string {
  if (s.lamp !== "green") return LAMP[s.lamp].text;
  const r = s.latest?.result;
  if (s.lateDays !== undefined) return /エラー|停止/.test(s.label) ? "text-red-700" : "text-amber-700";
  if (s.waiting) return "text-muted-foreground";
  if (r === "エラー" || r === "停止") return "text-red-700";
  if (r === "要確認") return "text-amber-700";
  return LAMP.green.text;
}

function Dot({ lamp }: { lamp: Lamp }) {
  return <span className={`inline-block h-2.5 w-2.5 flex-none rounded-full ${LAMP[lamp].dot}`} aria-hidden />;
}

/** 予定・理由など、最初の一覧に出さなくてよい補足。タップで開く */
function TaskMore({ s }: { s: TaskStatus }) {
  const reason = s.latest?.reason && s.latest.result !== "成功" ? s.latest.reason : "";
  return (
    <details className="group">
      <summary className="flex min-h-[44px] cursor-pointer list-none items-center gap-1 text-xs font-medium text-muted-foreground [&::-webkit-details-marker]:hidden">
        <ChevronRight className="h-3.5 w-3.5 flex-none transition-transform group-open:rotate-90" aria-hidden />
        詳細
      </summary>
      <div className="pb-2 pl-5 text-xs">
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
          <dt className="text-muted-foreground">予定</dt>
          <dd>{s.def.scheduleLabel}<span className="whitespace-nowrap">（{s.def.where}）</span></dd>
          <dt className="text-muted-foreground">最後の記録</dt>
          <dd className="tabular-nums">{formatJstShort(s.latest?.at)}</dd>
          <dt className="text-muted-foreground">次の予定</dt>
          <dd className="tabular-nums">{formatJstShort(s.next)}</dd>
        </dl>
        {reason && <div className={`mt-1 [word-break:auto-phrase] [text-wrap:pretty] ${tone(s)}`}><Reason text={reason} /></div>}
      </div>
    </details>
  );
}

export default function AutoTasks() {
  const syncedAt = useMemo(() => new Date(TASK_LOG_SYNCED_AT), []);
  const stores = useMemo(() => summarizeStores(GBP_HISTORY, syncedAt), [syncedAt]);
  const status = useMemo(
    () =>
      summarizeTasks(TASK_LOG, GBP_HISTORY, syncedAt).map((s) => (s.def.source === "gbp" ? gbpTaskStatus(s, stores, syncedAt) : s)),
    [syncedAt, stores],
  );
  const stale = syncIsStale(syncedAt, new Date());
  const ads = useAdsData();
  const lineDrops = useMemo(
    () => (ads.raw ? detectLineRegistrationDrops(ads.raw.monet, ads.raw.lmessage, jstToday()) : []),
    [ads.raw],
  );
  // 院ごとの表は初期では閉じる。赤・黄の件数は見出しに残す。#gbp のときは開く
  const [gbpOpen, setGbpOpen] = useState(
    () => typeof window !== "undefined" && window.location.hash === "#gbp",
  );
  const gbpRed = stores.filter((s) => s.lamp === "red").length;
  const gbpYellow = stores.filter((s) => s.lamp === "yellow").length;
  const gbpRef = useRef<HTMLDetailsElement>(null);
  const openGbp = () => {
    setGbpOpen(true);
    // 開いた中身が描画されてから動かす（描画前だと位置がずれて動かないことがある）
    setTimeout(() => gbpRef.current?.scrollIntoView({ block: "start" }), 60);
  };
  useEffect(() => {
    // 院の遅れで開いた場合は動かさない（先に上の帯を見せる）。#gbp 付きで来たときだけ移動する
    if (typeof window !== "undefined" && window.location.hash === "#gbp") setTimeout(() => gbpRef.current?.scrollIntoView({ block: "start" }), 60);
    // 初回だけ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const recent = useMemo(
    // Googleマップの自動公開前の手動テストは「動いた記録」に並べない
    // 日時の書式が混ざる（GBPは +00:00、タスク記録は +09:00）ので、文字ではなく時刻で並べる
    () => [...TASK_LOG, ...gbpRuns(GBP_HISTORY.filter((e) => !isBeforeAuto(e)))].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 30),
    [],
  );

  // 1日以内の遅れ・失敗・要確認だけでは帯を出さない（行の色と文言に任せる）
  const headline = headlineForTasks(status, stale);

  return (
    <DashboardLayout breadcrumbs={[{ label: "自動タスク" }]}>
      <div className="space-y-6" data-testid="verify-tasks-root" data-verify-synced={TASK_LOG_SYNCED_AT}>
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-foreground">
            <Activity className="w-5 h-5 text-primary" />
            自動タスク
            {/* 帯が無いときも、いつ時点の画面かは分かるようにする（帯があるときは帯の右端に出る） */}
            {!headline && (
              <span className="ml-auto text-xs font-normal tabular-nums whitespace-nowrap text-muted-foreground" data-testid="tasks-synced-at">
                {formatJstShort(TASK_LOG_SYNCED_AT)} 時点
              </span>
            )}
          </h1>
          <details className="group mt-1">
            <summary className="flex min-h-[44px] cursor-pointer list-none items-center gap-1 text-xs font-medium text-muted-foreground [&::-webkit-details-marker]:hidden">
              <ChevronRight className="h-3.5 w-3.5 flex-none transition-transform group-open:rotate-90" aria-hidden />
              この画面の見方
            </summary>
            <p className="pb-2 pl-5 text-xs text-muted-foreground [word-break:auto-phrase] [text-wrap:pretty]">
              {"monetの自動タスクが予定どおり動いたかの一覧です。8時台から22時台まで2時間おきに記録を取り込みます（GitHub の混雑で遅れることがあります）。画面の「◯時点」が取り込んだ時刻です。予定日より2日以上遅れると黄、3日以上遅れると赤になります。"}
            </p>
          </details>
        </div>

        {headline && (
        <section
          className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border p-4 shadow-sm ${
            headline.lamp === "yellow" ? "border-amber-200 bg-amber-50" : "border-red-200 bg-red-50"
          }`}
          data-testid="tasks-headline"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <Dot lamp={headline.lamp} />
            <span className={`text-lg font-bold [word-break:auto-phrase] ${LAMP[headline.lamp].text}`}><Label text={headline.text} /></span>
          </div>
          <div className="w-full text-xs text-muted-foreground sm:ml-auto sm:w-auto">
            {headline.sub.map((x) => (
              <span key={x}>
                <span className="whitespace-nowrap">{x} ／</span>{" "}
              </span>
            ))}
            <span className="tabular-nums whitespace-nowrap">{formatJstShort(TASK_LOG_SYNCED_AT)} 時点</span>
          </div>
        </section>
        )}

        <span hidden data-testid="verify-metric" data-verify-id="AF2" data-verify-slot="01" data-verify-value={String(lineDrops.length)} />
        {lineDrops.length > 0 && (
          <section className="space-y-2" data-testid="line-drop-warnings" aria-label="LINE登録の急落">
            {lineDrops.map((w) => (
              <div key={w.store} className="rounded-2xl border border-red-200 bg-red-50 p-4 shadow-sm">
                <div className="flex min-w-0 items-start gap-2.5">
                  <span className="mt-1.5"><Dot lamp="red" /></span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-red-700 [word-break:auto-phrase] [text-wrap:pretty]">{formatLineDrop(w)}</p>
                    <p className="mt-1 text-xs text-red-700 [word-break:auto-phrase]">{LINE_DROP_HINT}</p>
                  </div>
                </div>
              </div>
            ))}
          </section>
        )}

        <section className="rounded-2xl border border-border/60 bg-white/70 p-4 shadow-sm">
          <h2 className="mb-3 text-sm font-bold text-foreground">動いている自動タスク</h2>
          <ul className="space-y-2 lg:hidden" data-testid="tasks-cards">
            {status.map((s) => (
              <li key={s.def.name} className={`rounded-xl border border-border/40 p-3 ${LAMP[s.lamp].row}`} data-testid="verify-task" data-verify-task={s.def.name} data-verify-lamp={s.lamp} data-verify-at={s.latest?.at ?? ""} data-verify-state={s.label} data-verify-count={s.latest?.count != null && s.label === s.latest.result && s.latest.result === "成功" ? String(s.latest.count) : ""} data-verify-reason={s.latest?.reason && s.latest.result !== "成功" ? s.latest.reason : ""} data-verify-next={s.next ?? ""}>
                <div className="flex flex-wrap items-center gap-x-2">
                  <Dot lamp={statusDot(s)} />
                  <span className="font-bold whitespace-nowrap">{s.def.name}</span>
                  <span className={`ml-auto text-xs font-medium whitespace-nowrap ${tone(s)}`}>
                    {s.label.length > 6 ? "" : s.label}
                    {s.latest?.count != null && s.label === s.latest.result && s.latest.result === "成功" && <span className="ml-1 font-normal tabular-nums">{s.latest.count}件</span>}
                  </span>
                </div>
                {s.label.length > 6 && <div className={`mt-1 pl-[18px] text-xs font-medium [word-break:auto-phrase] ${tone(s)}`}><Label text={s.label} /></div>}
                <div className="pl-[18px]"><TaskMore s={s} /></div>
                {s.def.source === "gbp" && (
                  <button type="button" onClick={openGbp} className="mt-2 ml-[18px] inline-flex min-h-[44px] items-center text-xs font-medium text-primary">
                    院ごとの公開を見る
                  </button>
                )}
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full text-sm" data-testid="tasks-status">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="py-1.5 pr-3 font-medium">タスク</th>
                  <th className="py-1.5 pr-3 font-medium">予定</th>
                  <th className="py-1.5 pr-3 font-medium">最後の記録</th>
                  <th className="py-1.5 pr-3 font-medium">次の予定</th>
                  <th className="py-1.5 font-medium">状態</th>
                </tr>
              </thead>
              <tbody>
                {status.map((s) => (
                  <tr key={s.def.name} className={`border-t border-border/40 align-top ${LAMP[s.lamp].row}`} data-testid="verify-task" data-verify-task={s.def.name} data-verify-lamp={s.lamp} data-verify-at={s.latest?.at ?? ""} data-verify-state={s.label} data-verify-count={s.latest?.count != null && s.label === s.latest.result && s.latest.result === "成功" ? String(s.latest.count) : ""} data-verify-reason={s.latest?.reason && s.latest.result !== "成功" ? s.latest.reason : ""} data-verify-next={s.next ?? ""}>
                    <td className="py-2 pr-3">
                      <div className="flex items-center gap-2 font-medium whitespace-nowrap">
                        <Dot lamp={statusDot(s)} />
                        {s.def.name}
                      </div>
                      <div className="pl-[18px] text-[11px] text-muted-foreground">{s.def.where}</div>
                      {s.def.source === "gbp" && (
                        <button type="button" onClick={openGbp} className="ml-[18px] inline-flex min-h-[44px] items-center text-xs font-medium text-primary hover:underline">
                          院ごとの公開を見る
                        </button>
                      )}
                    </td>
                    <td className="py-2 pr-3 whitespace-nowrap">{s.def.scheduleLabel}</td>
                    <td className="py-2 pr-3 whitespace-nowrap tabular-nums">{formatJstShort(s.latest?.at)}</td>
                    <td className="py-2 pr-3 whitespace-nowrap tabular-nums">{formatJstShort(s.next)}</td>
                    <td className={`py-2 text-xs ${tone(s)}`}>
                      <div className="font-medium whitespace-nowrap">
                        <Label text={s.label} />
                        {s.latest?.count != null && s.label === s.latest.result && s.latest.result === "成功" && (
                          <span className="ml-1 font-normal tabular-nums">{s.latest.count}件</span>
                        )}
                      </div>
                      {s.latest?.reason && s.latest.result !== "成功" && (
                        <details className="group mt-0.5">
                          <summary className="flex min-h-[44px] cursor-pointer list-none items-center gap-1 text-[11px] font-medium text-muted-foreground [&::-webkit-details-marker]:hidden">
                            <ChevronRight className="h-3.5 w-3.5 flex-none transition-transform group-open:rotate-90" aria-hidden />
                            理由
                          </summary>
                          <div className="min-w-[12rem] pb-1 text-[11px] opacity-80 [word-break:auto-phrase] [text-wrap:pretty]"><Reason text={s.latest.reason} /></div>
                        </details>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <details
          id="gbp"
          ref={gbpRef}
          open={gbpOpen}
          onToggle={(e) => setGbpOpen(e.currentTarget.open)}
          className="group scroll-mt-20 rounded-2xl border border-border/60 bg-white/70 px-4 shadow-sm"
          data-testid="gbp-detail"
        >
          <summary className="flex min-h-[48px] cursor-pointer list-none items-center gap-1.5 text-sm font-bold text-foreground [&::-webkit-details-marker]:hidden">
            <ChevronRight className="h-4 w-4 flex-none text-muted-foreground transition-transform group-open:rotate-90" aria-hidden />
            Googleマップ 院ごとの公開状況
            {gbpRed > 0 && <span className="text-xs font-bold text-red-700">赤 {gbpRed}</span>}
            {gbpYellow > 0 && <span className="text-xs font-bold text-amber-700">黄 {gbpYellow}</span>}
          </summary>
          <div className="pb-4">{gbpOpen && <GbpDetail />}</div>
        </details>

        <details className="group rounded-2xl border border-border/60 bg-white/70 px-4 shadow-sm" data-testid="tasks-recent">
          <summary className="flex min-h-[48px] cursor-pointer list-none items-center gap-1.5 text-sm font-bold text-foreground [&::-webkit-details-marker]:hidden">
            <ChevronRight className="h-4 w-4 flex-none text-muted-foreground transition-transform group-open:rotate-90" aria-hidden />
            最近の記録
            <span className="text-xs font-medium text-muted-foreground">{recent.length}件</span>
          </summary>
          {recent.length === 0 && (
            <p className="pb-4 text-sm text-muted-foreground">まだ記録がありません。各タスクが次に動いたときから並びます。</p>
          )}
          <ul className="divide-y divide-border/40 border-t border-border/40 pb-2">
            {recent.map((e, i) => {
              const lamp: Lamp = e.result === "成功" || e.result === "公開" ? "green" : e.result === "一部公開" ? "yellow" : e.result === "要確認" ? "yellow" : e.result === "対象なし" ? "gray" : "red";
              return (
                <li key={`${e.at}-${e.task}-${i}`} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2 text-sm">
                  <span className="text-xs text-muted-foreground tabular-nums whitespace-nowrap">{formatJstShort(e.at)}</span>
                  <span className="font-medium whitespace-nowrap">{e.task}</span>
                  <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-xs ${LAMP[lamp].text}`}>
                    <Dot lamp={lamp} />
                    {e.result}
                    {e.count != null && (e.result === "成功" || e.result === "公開") && <span className="tabular-nums">{e.count}件</span>}
                  </span>
                  {e.reason && (
                    <details className="group/reason w-full">
                      <summary className="flex min-h-[44px] cursor-pointer list-none items-center gap-1 text-[11px] font-medium text-muted-foreground [&::-webkit-details-marker]:hidden">
                        <ChevronRight className="h-3.5 w-3.5 flex-none transition-transform group-open/reason:rotate-90" aria-hidden />
                        理由
                      </summary>
                      <span className="block pb-1 pl-5 text-[11px] text-muted-foreground break-words [word-break:auto-phrase] [text-wrap:pretty]"><Reason text={e.reason} /></span>
                    </details>
                  )}
                </li>
              );
            })}
          </ul>
        </details>
      </div>
    </DashboardLayout>
  );
}
