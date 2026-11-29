/*
 * Design: monet Brand Identity — 水彩ブルー × コンクリートモダン
 * Layout: Top navigation + content area with breadcrumb hierarchy
 * Colors: Warm white base, monet water-blue accent, concrete grey secondary
 * Typography: Noto Sans JP (body), Inter (data)
 */
import { Link, useLocation } from "wouter";
import { ChevronRight, Menu, RefreshCw } from "lucide-react";
import { motion } from "framer-motion";
import type { ReactNode } from "react";

import DataHealthPanel from "@/components/DataHealthPanel";
import VerifyFreshness from "@/components/VerifyFreshness";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SETTINGS_TAB, shouldShowSettingsTab, visibleMainTabs } from "@/lib/navItems";
import { IS_ADMIN_BUILD } from "@/lib/appRole";
import { useIsEffectiveAdmin } from "@/contexts/ViewRole";
import { RoleViewSwitch } from "@/components/RoleViewSwitch";
import monetLogo from "@/assets/monet-logo.png";

const MONET_LOGO = monetLogo;

interface Breadcrumb {
  label: string;
  href?: string;
}

interface DashboardLayoutProps {
  children: ReactNode;
  breadcrumbs?: Breadcrumb[];
  lastUpdated?: Date | null;
  onRefresh?: () => void;
  loading?: boolean;
  /**
   * データ点検パネルの出し方。
   * "issuesOnly"（既定）… 確認したいことがあるときだけ出す。
   * "always"           … 以前は問題が無くても緑帯を出していた。いまは問題が無いとき帯を出さない。
   * "off"              … 出さない。
   * 2026-09-12 まではトップ（Home）だけがこのパネルを自前で置いていたため、
   * 他のページを見ている人には数字がおかしくなっていても気づけなかった。
   */
  healthPanel?: "always" | "issuesOnly" | "off";
}

export default function DashboardLayout({
  children,
  breadcrumbs = [],
  lastUpdated,
  onRefresh,
  loading,
  healthPanel = "issuesOnly",
}: DashboardLayoutProps) {
  const [location, setLocation] = useLocation();
  // 管理者ビルドでは切替の状態。スタッフ向けビルドは常に false（広告タブはバンドルにも無い）
  const isAdmin = useIsEffectiveAdmin();
  const showHomeCrumb = isAdmin;
  const shownCrumbs = isAdmin ? breadcrumbs : breadcrumbs.filter(c => c.label !== "ホーム");
  const tabs = visibleMainTabs(isAdmin);
  // 設定タブは押しても入れないので出さない（2026-09-13）。判定は navItems.ts に集約。
  const showSettings = shouldShowSettingsTab(isAdmin);
  // モバイル下部ナビは1行あたり5個までしか横に並ばない（375px幅・和文ラベル）。
  // それを超えたら2行グリッドに切り替える。1行に詰めると「カウンセリング」等が
  // 3行に折り返して56pxのバーからはみ出し、末尾の1文字が切れる（2026-09-01 実測）。
  const compactBottomNav = tabs.length + (showSettings ? 1 : 0) > 5;
  // 上部タブのフルラベルは、本数が多いと 1280px でもロゴに重なる
  const manyTabs = tabs.length >= 8;

  return (
    <div className="min-h-screen bg-background">
      {/* Top Navigation */}
      <header className="sticky top-0 z-50 border-b border-border/60 bg-white/85 backdrop-blur-md">
        {/*
          管理者ビルドだけ、ロゴをタブの1段上に上げ、その右に表示切替を置く。
          スタッフ向けビルドは下の1段（ロゴ＋タブ）のまま。切替は出さない。
        */}
        {IS_ADMIN_BUILD && (
          <div className="container flex items-center gap-2 sm:gap-3 min-h-16 py-1.5">
            <Link href="/">
              <div className="flex min-h-[44px] shrink-0 items-center gap-2 sm:gap-3 group cursor-pointer">
                <img
                  src={MONET_LOGO}
                  alt="monet"
                  className="h-9 w-auto object-contain"
                />
                <div className="flex flex-col">
                  <span className="text-base font-bold text-foreground leading-tight">
                    monet
                  </span>
                  <span className="text-[10px] text-muted-foreground leading-tight tracking-wider">
                    DASHBOARD
                  </span>
                </div>
              </div>
            </Link>
            <RoleViewSwitch />
            {/* 狭い画面では更新・メニューをこの段の右端へ。タブ段は lg 未満では出さない */}
            <div className="ml-auto flex items-center gap-1 lg:hidden">
              {onRefresh && (
                <button
                  onClick={onRefresh}
                  disabled={loading}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-lg hover:bg-accent transition-colors text-muted-foreground hover:text-foreground disabled:opacity-50"
                  title="データを更新"
                >
                  <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
                </button>
              )}
              {!isAdmin && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      className="p-2 rounded-lg hover:bg-accent transition-colors text-foreground"
                      aria-label="ページを選ぶ"
                    >
                      <Menu className="w-5 h-5" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48">
                    {tabs.map((tab) => (
                      <DropdownMenuItem
                        key={tab.href}
                        onSelect={() => setLocation(tab.href)}
                        className={`gap-2 py-2.5 text-sm ${tab.isActive(location) ? "font-bold text-primary" : ""}`}
                      >
                        <tab.icon className="w-4 h-4 shrink-0" />
                        {tab.label}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          </div>
        )}
        <div className={`container items-center justify-between ${IS_ADMIN_BUILD ? "hidden h-14 border-t border-border/40 lg:flex" : "flex h-16"}`}>
          {!IS_ADMIN_BUILD && (
          <Link href="/">
            <div className="flex min-h-[44px] shrink-0 items-center gap-3 group cursor-pointer">
              <img
                src={MONET_LOGO}
                alt="monet"
                className="h-9 w-auto object-contain"
              />
              <div className="flex flex-col">
                <span className="text-base font-bold text-foreground leading-tight">
                  monet
                </span>
                <span className="text-[10px] text-muted-foreground leading-tight tracking-wider">
                  DASHBOARD
                </span>
              </div>
            </div>
          </Link>
          )}

          {/*
            上部タブは lg（1024px）以上だけ。md（768px）では管理者の7タブが
            ロゴに重なるため、lg 未満は下部ナビに任せる。
            lg〜xl 未満はまだ幅が足りないので短いラベル・狭い gap にする
            （1024px でフルラベルにするとロゴとの隙間が 0 になる・2026-09-01 実測）。
            管理者のタブが8本以上のときはフルラベルを 2xl（1536px）からにする。
            管理者ビルドではロゴは上の段にあり、この段はタブだけ。
          */}
          <nav className={`hidden lg:flex min-w-0 items-center gap-3 xl:gap-6 ${IS_ADMIN_BUILD ? "" : "lg:mx-4"}`}>
            {tabs.map((tab) => (
              <Link key={tab.href} href={tab.href}>
                <span
                  className={`flex min-h-[44px] items-center gap-1.5 xl:gap-2 whitespace-nowrap text-sm font-medium transition-colors hover:text-primary ${
                    tab.isActive(location) ? "text-foreground" : "text-muted-foreground"
                  }`}
                >
                  <tab.icon className="w-4 h-4 shrink-0" />
                  <span className={manyTabs ? "2xl:hidden" : "xl:hidden"}>{tab.shortLabel}</span>
                  <span className={manyTabs ? "hidden 2xl:inline" : "hidden xl:inline"}>{tab.label}</span>
                </span>
              </Link>
            ))}
            {showSettings && (
              <>
                <div className="w-px h-5 bg-border/60" />
                <Link href={SETTINGS_TAB.href}>
                  <span className="flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-muted-foreground/70 hover:text-primary transition-colors px-2.5 py-1.5 rounded-md border border-border/50 hover:border-primary/30 hover:bg-primary/5">
                    <SETTINGS_TAB.icon className="w-3.5 h-3.5 shrink-0" />
                    {SETTINGS_TAB.label}
                  </span>
                </Link>
              </>
            )}
          </nav>

          <div className="flex items-center gap-3">
            {/* タブが多いと 1024〜1279px で最終更新の文字がタブに重なるので、その幅では出さない（2026-11-26 独立監査） */}
            {lastUpdated && (
              <span className={`text-xs text-muted-foreground whitespace-nowrap ${manyTabs ? "hidden xl:block" : "hidden sm:block"}`}>
                最終更新: {lastUpdated.toLocaleTimeString("ja-JP")}
              </span>
            )}
            {onRefresh && (
              <button
                onClick={onRefresh}
                disabled={loading}
                className="inline-flex h-11 w-11 items-center justify-center rounded-lg hover:bg-accent transition-colors text-muted-foreground hover:text-foreground disabled:opacity-50"
                title="データを更新"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
              </button>
            )}
            {/* スタッフ向け: 下部ナビと同じページを右上の三本線からも選べる（2026-10-02 林さん指示） */}
            {!isAdmin && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    className="lg:hidden p-2 rounded-lg hover:bg-accent transition-colors text-foreground"
                    aria-label="ページを選ぶ"
                  >
                    <Menu className="w-5 h-5" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  {tabs.map((tab) => (
                    <DropdownMenuItem
                      key={tab.href}
                      onSelect={() => setLocation(tab.href)}
                      className={`gap-2 py-2.5 text-sm ${tab.isActive(location) ? "font-bold text-primary" : ""}`}
                    >
                      <tab.icon className="w-4 h-4 shrink-0" />
                      {tab.label}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </div>
      </header>

      {/* Breadcrumbs（スタッフ向けは先頭の「ホーム ＞」を出さない。2026-10-02 林さん指示） */}
      {shownCrumbs.length > 0 && (
        <div className="border-b border-border/40 bg-white/40">
          <div className="container py-0.5">
            <nav className="flex items-center gap-1.5 text-sm">
              {showHomeCrumb && (
                <Link href="/">
                  <span className="inline-flex min-h-[44px] min-w-[44px] items-center text-muted-foreground hover:text-primary transition-colors cursor-pointer">
                    ホーム
                  </span>
                </Link>
              )}
              {shownCrumbs.map((crumb, i) => (
                <span key={i} className="flex items-center gap-1.5">
                  {(showHomeCrumb || i > 0) && <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/50" />}
                  {crumb.href ? (
                    <Link href={crumb.href}>
                      <span className="inline-flex min-h-[44px] items-center text-muted-foreground hover:text-primary transition-colors cursor-pointer">
                        {crumb.label}
                      </span>
                    </Link>
                  ) : (
                    <span className="text-foreground font-medium">{crumb.label}</span>
                  )}
                </span>
              ))}
            </nav>
          </div>
        </div>
      )}

      {/* Main Content */}
      <motion.main
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: "easeOut" }}
        className={`container py-6 lg:pb-16 ${compactBottomNav ? "pb-32" : "pb-24"}`}
      >
        <VerifyFreshness />
        {/* データ点検はスタッフが直せる内容ではなく不安を招くだけなので、管理者向けビルドだけに出す */}
        {isAdmin && healthPanel !== "off" && <DataHealthPanel hideWhenOk={healthPanel !== "always"} />}
        {children}
      </motion.main>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 z-50 lg:hidden border-t border-border/60 bg-white/95 backdrop-blur-md safe-area-bottom">
        <div
          className={
            compactBottomNav
              ? // 9個以上は5列、6〜8個は4列（管理者は8個＝4列×2段）。最後の1個が3段目に取り残されないようにする
                tabs.length + (showSettings ? 1 : 0) > 8
                ? "grid grid-cols-5 py-1"
                : "grid grid-cols-4 py-1"
              : "flex items-center justify-around h-14"
          }
        >
          {tabs.map((tab) => (
            <Link key={tab.href} href={tab.href}>
              <div
                className={`flex flex-col items-center gap-0.5 py-1.5 rounded-lg transition-colors ${
                  compactBottomNav ? "px-1" : "px-4"
                } ${tab.isActive(location) ? "text-primary" : "text-muted-foreground"}`}
              >
                <tab.icon className="w-5 h-5 shrink-0" />
                {/* 和文ラベルを途中で折り返さない（「カウンセリン／グ」を防ぐ） */}
                <span className="text-[10px] font-medium whitespace-nowrap">
                  {tab.shortLabel}
                </span>
              </div>
            </Link>
          ))}
          {showSettings && (
            <Link href={SETTINGS_TAB.href}>
              <div
                className={`flex flex-col items-center gap-0.5 py-1.5 rounded-lg transition-colors text-muted-foreground/60 ${
                  compactBottomNav ? "px-1" : "px-4"
                }`}
              >
                <SETTINGS_TAB.icon className="w-5 h-5 shrink-0" />
                <span className="text-[10px] font-medium whitespace-nowrap">
                  {SETTINGS_TAB.shortLabel}
                </span>
              </div>
            </Link>
          )}
        </div>
      </nav>
    </div>
  );
}
