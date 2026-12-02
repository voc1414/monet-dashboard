# monetダッシュボード 照合の棚卸し・残作業（公開用・2026-12-02）

これは、dots（GPT）と Codex が残作業を進めるための公開用コピーである。元は 2026-12-02 時点の棚卸しメモ。公開リポジトリ向けに、スタッフ・応募者・お客さんの名前、NPS の回答本文、メールアドレス、トークン、内部パスを除いてある。

状態列（照合・取得・検知・継続）の正本は、同じディレクトリの `items.csv`（149項目。2026-12-02 12:57 JST の数え直し）。守るルールは `rules.md`。

---

# T-56 照合カバー棚卸し（読み取りのみ）— 2026-12-02 21:43 JST（§7 を 22:01 JST に追記）

何も変更していない時点の記録（コード・PR・GAS・Notion・Sheets・送信すべてなし）。リポは origin/main（fd80f9e）を読み取り専用で確認した。スタッフ・応募者・お客さんの名前は入れていない。**事実**と**推定**を分けて書く。

## 0. 先に読む（数の訂正を含む）

1. **「99」は項目ではなく「行」の数。** `VERIFY_ROW_IDS` は99行（latest.json も99行・12/2 08:23 JST に全部 match）。内訳は、項目ID27個ぶん（H1・G1〜G5×11院=55・T1〜T4×6本=24・R1〜R11・R15〜R17・NPS-L1/L2/S1）＋ sync.task-snapshot・sync.gbp-snapshot の2行（items.csv に項目として無い補助行）。〔事実：items.ts と latest.json を数えた〕
2. **だから「149−99＝50」は成り立たない。** 項目（分母149）で数えると、`VERIFY_ROW_IDS` に入っている項目IDは27、**入っていないのは122項目**（148行のうち121＋R18）。〔事実〕
3. **リポの items.csv は R18 の1行だけ。** 148行の台帳はリポ外の148行台帳（11/30 22:02 更新。リポには無い）。この棚卸しはその148行＋R18＝149で数えた。台帳の「自動照合の有無」列は G/T/H1 などが「ない」のまま古い（事実：台帳は11/30 22:02、同日以降の照合追加を反映していない）。
4. **照合の点数は別の数え方：照合◯は15**（H1＋R1〜R11＝12 確定、R15〜R17＝3 条件付き。2026-12-02 12:57 JST の数え直し表（本ディレクトリの items.csv））。VERIFY_ROW_IDS に入っている27項目のうち**12項目は照合◯ではない**：G1〜G5・T1〜T4（9項目）は照合コードが画面と同じ関数（`gbpSummary.summarize`・`taskSummary.summarizeTasks`）を import していて独立していない（evaluate.ts 8〜9行で今も確認）、NPS-L1/L2/S1 は別コードの再集計が不一致（全期間のスタッフ一覧で画面47行・再集計41行）。
5. したがって「照合を作る残り」は、広い読みで **134項目**（未カバー122＋カバー済みだが◯でない12）。このファイルは134すべてを扱う（狭めない）。
6. **佑馬さんが 12/2 21時台に承認した80項目の項目別表は §7。** 残り54の着手日（推定）は §8。
7. **12/3 から NPS の元シートが変わる。比較と影響は §9。**

| 見方 | 数 |
|---|---|
| 全項目（分母） | 149（148＋R18） |
| VERIFY_ROW_IDS に項目IDがある | 27 |
| **入っていない項目** | **122**（§2の表） |
| 入っているが照合◯でない | 12（§1） |
| 照合◯ | 15 |

## 1. 入っているのに照合◯でない12項目

| 項目ID | 理由（事実） | 直し方（推定） |
|---|---|---|
| G1〜G5（5項目×11院） | 照合が画面と同じ関数を import。判定の誤りは照合で拾えない（gbp_check.md）。余分な行・二重・退職者相当の確認も無い | 画面の関数を使わず、Notion GBP履歴の写しから別に集計し直す。0.5日 |
| T1〜T4（4項目×6本） | 同上（taskSummary.summarizeTasks を import） | 同じ。0.5日 |
| NPS-L1・NPS-L2・NPS-S1 | 別コード再集計と画面が不一致（全期間のスタッフ一覧 47行 vs 41行）。sync-staff の12/2分が未実行で名簿が12/1版 | 不一致の原因特定（名寄せ・除外ルール・名簿の古さのどれか。原因は未確認）。1日 |

## 2. VERIFY_ROW_IDS に入っていない122項目の一覧

列：取得＝本ディレクトリの items.csv の状態列（12/2 12:58）の◯×。**「既存syncで取得済みか」「共通の障害」はグループ単位で§3に書いた**（同じ元データを同じ経路で読むため）。展開は台帳の「展開件数」。


| 項目ID | 画面 | 指標 | 展開 | 元データ | 取得（12/2 数え直し） | 照合で比べるもの | 佑馬さんの判断が要る点 | グループ（共通の取得状況・障害は§3） |
|---|---|---|---|---|---|---|---|---|
| D1 | 管理者 /diagnosis | 広告費 | 11 | Meta（広告セット名で集客分を院に割当） | × | 自動取得した元データから別計算 vs 画面のスナップショット（取得の自動化が先） | Meta 読み取り鍵の GitHub secret 設置 | P9 |
| D2 | 管理者 /diagnosis | LINE登録 | 11 | スプシ1z5JU タブlmessage | × | 自動取得した元データから別計算 vs 画面のスナップショット（取得の自動化が先） | — | P9 |
| D3 | 管理者 /diagnosis | 登録単価（広告費÷LINE登録） | 11 | 計算 | × | 自動取得した元データから別計算 vs 画面のスナップショット（取得の自動化が先） | — | P9 |
| D4 | 管理者 /diagnosis | 登録率（LINE登録÷リード） | 11 | 計算 | × | 自動取得した元データから別計算 vs 画面のスナップショット（取得の自動化が先） | — | P9 |
| D5 | 管理者 /diagnosis | リード | 11 | Meta | × | 自動取得した元データから別計算 vs 画面のスナップショット（取得の自動化が先） | Meta 読み取り鍵の GitHub secret 設置 | P9 |
| D6 | 管理者 /diagnosis | 空き枠（カット・2週間） | 11 | HPB各院ページ（fetch_hpb_slots.py） | × | 自動取得した元データから別計算 vs 画面のスナップショット（取得の自動化が先） | 取れない場合の置き場の判断 | P9 |
| D7 | 管理者 /diagnosis | 新規来店 | 11 | スプシ1nR36 タブdaily_new | × | 自動取得した元データから別計算 vs 画面のスナップショット（取得の自動化が先） | — | P9 |
| D8 | 管理者 /diagnosis | LP95%到達 | 11 | Clarity（ブラウザで目視） | × | 自動取得した元データから別計算 vs 画面のスナップショット（取得の自動化が先） | Clarity API 鍵の発行 | P9 |
| D9 | 管理者 /diagnosis | CTR | 11 | Meta（未取得で「確認中」表示） | × | 自動取得した元データから別計算 vs 画面のスナップショット（取得の自動化が先） | Meta 読み取り鍵の GitHub secret 設置 | P9 |
| D10 | 管理者 /diagnosis | CPM | 11 | Meta（未取得で「確認中」表示） | × | 自動取得した元データから別計算 vs 画面のスナップショット（取得の自動化が先） | Meta 読み取り鍵の GitHub secret 設置 | P9 |
| D11 | 管理者 /diagnosis | 判定（旧基準 A/B/C） | 11 | 判定ルール（旧：¥600・5枠・35%・40%） | × | 自動取得した元データから別計算 vs 画面のスナップショット（取得の自動化が先） | — | P9 |
| D12 | 管理者 /diagnosis | 全店合計（広告費・リード・LINE登録・登録単価・登録率） | 5 | D1〜D5の合計 | × | 自動取得した元データから別計算 vs 画面のスナップショット（取得の自動化が先） | — | P9 |
| A1 | 管理者 /ads 集客・店舗別一覧 | 1日予算 | 12 | 1z5JU monet/adset_meta（Meta→SyncWith） | × | 1z5JU 該当タブの別コード集計 vs 画面の行。完全一致 | 照合範囲（シートまで／Meta本体まで） | P5 |
| A2 | 管理者 /ads 集客・店舗別一覧 | 消化額 | 12 | 1z5JU monet（Meta→SyncWith） | ◯ | 1z5JU 該当タブの別コード集計 vs 画面の行。完全一致 | 照合範囲（シートまで／Meta本体まで） | P5 |
| A3 | 管理者 /ads 集客・店舗別一覧 | HPB費用（¥55,000×月数・按分） | 12 | コード内の定数（storeOpening.ts） | × | 自動取得した元データから別計算 vs 画面のスナップショット（取得の自動化が先） | HPB費用の元データを決める／定数の扱い | P9 |
| A4 | 管理者 /ads 集客・店舗別一覧 | LINE登録 | 12 | 1z5JU lmessage（L Message集計 2:00） | ◯ | 1z5JU 該当タブの別コード集計 vs 画面の行。完全一致 | — | P5 |
| A5 | 管理者 /ads 集客・店舗別一覧 | LINE単価 | 12 | 計算 | ◯ | 計算値。シートの生の値から別に計算 vs 画面（0除算の表示も同じ） | — | P5 |
| A6 | 管理者 /ads 集客・店舗別一覧 | リード | 12 | 1z5JU monet（Meta→SyncWith） | ◯ | 1z5JU 該当タブの別コード集計 vs 画面の行。完全一致 | — | P5 |
| A7 | 管理者 /ads 集客・店舗別一覧 | 新規数 | 12 | 1nR36 daily_new（salonboard-scraper） | ◯ | 1nR36 該当タブ（store_official／daily_new／stylist_flat）の別コード集計 vs 画面。完全一致＋重複・退職者・名寄せ漏れなし | Mac mini 代替案の選択 | P6 |
| A8 | 管理者 /ads 集客・店舗別一覧 | CPA | 12 | 計算（広告費＋HPB費用）÷新規 | ◯ | 計算値。1nR36 の生の値（＋月末報告書の雇用形態）から別に計算 vs 画面 | Mac mini 代替案の選択 | P6 |
| A9 | 管理者 /ads 集客・店舗別一覧 | ROAS | 12 | 計算 1nR36 store_newsales÷費用 | ◯ | 計算値。1nR36 の生の値（＋月末報告書の雇用形態）から別に計算 vs 画面 | Mac mini 代替案の選択 | P6 |
| A10 | 管理者 /ads 集客・店舗別一覧 | CPL | 12 | 計算 | ◯ | 計算値。シートの生の値から別に計算 vs 画面（0除算の表示も同じ） | — | P5 |
| A11 | 管理者 /ads 集客・店舗別一覧 | CTR | 12 | 1z5JU monet | ◯ | 1z5JU 該当タブの別コード集計 vs 画面の行。完全一致 | — | P5 |
| A12 | 管理者 /ads 集客・店舗別一覧 | CPC | 12 | 1z5JU monet | ◯ | 1z5JU 該当タブの別コード集計 vs 画面の行。完全一致 | — | P5 |
| A13 | 管理者 /ads 集客・店舗別一覧 | フリーク（日平均） | 12 | 1z5JU monet | ◯ | 1z5JU 該当タブの別コード集計 vs 画面の行。完全一致 | — | P5 |
| AK1 | 管理者 /ads 求人・エリア別一覧 | 1日予算 | 7 | 1z5JU monet/lmessage | ◯ | 1z5JU 該当タブの別コード集計 vs 画面の行。完全一致 | — | P5 |
| AK2 | 管理者 /ads 求人・エリア別一覧 | 消化額 | 7 | 1z5JU monet/lmessage | ◯ | 1z5JU 該当タブの別コード集計 vs 画面の行。完全一致 | — | P5 |
| AK3 | 管理者 /ads 求人・エリア別一覧 | LINE登録 | 7 | 1z5JU monet/lmessage | ◯ | 1z5JU 該当タブの別コード集計 vs 画面の行。完全一致 | — | P5 |
| AK4 | 管理者 /ads 求人・エリア別一覧 | LINE単価 | 7 | 1z5JU monet/lmessage | ◯ | 1z5JU 該当タブの別コード集計 vs 画面の行。完全一致 | — | P5 |
| AK5 | 管理者 /ads 求人・エリア別一覧 | リード | 7 | 1z5JU monet/lmessage | ◯ | 1z5JU 該当タブの別コード集計 vs 画面の行。完全一致 | — | P5 |
| AK6 | 管理者 /ads 求人・エリア別一覧 | CPL | 7 | 1z5JU monet/lmessage | ◯ | 1z5JU 該当タブの別コード集計 vs 画面の行。完全一致 | — | P5 |
| AK7 | 管理者 /ads 求人・エリア別一覧 | CTR | 7 | 1z5JU monet/lmessage | ◯ | 1z5JU 該当タブの別コード集計 vs 画面の行。完全一致 | — | P5 |
| AK8 | 管理者 /ads 求人・エリア別一覧 | CPC | 7 | 1z5JU monet/lmessage | ◯ | 1z5JU 該当タブの別コード集計 vs 画面の行。完全一致 | — | P5 |
| AK9 | 管理者 /ads 求人・エリア別一覧 | フリーク（日平均） | 7 | 1z5JU monet/lmessage | ◯ | 1z5JU 該当タブの別コード集計 vs 画面の行。完全一致 | — | P5 |
| AC1 | 管理者 /ads キャンペーン別／広告セット別一覧 | 13列（集客）／9列（求人） | 未確定 | 1z5JU monet/adset_meta | × | 展開数（列・日）を先に定義し、行ごとの値をシートと完全一致で比べる | 照合範囲（シートまで／Meta本体まで） | P5 |
| AG1 | 管理者 /ads | 日次リード推移（集客／求人） | 未確定 | 1z5JU monet | ◯ | 展開数（列・日）を先に定義し、行ごとの値をシートと完全一致で比べる | — | P5 |
| AF1 | 管理者 /ads | データ最新日 | 1 | 1z5JU monet | ◯ | 画面の「データ最新日」とシート（monet）の最新日が一致 | — | P5 |
| AF2 | 管理者 /ads | LINE登録の急な落ち込み警告 | 11 | 1z5JU monet・lmessage（lineDropWarning.ts） | ◯ | 落ち込み警告が出る院の集合を、シートから別実装で再計算して画面と一致 | — | P5 |
| AF3 | 管理者 /ads | 抜けている日の注記・その他（エリアなし）件数 | 2 | 1z5JU lmessage | ◯ | 抜けている日の注記と「その他（エリアなし）」件数を lmessage から再計算して一致 | — | P5 |
| H2 | 管理者 / 店舗一覧 | 全店総合売上 | 1 | スプシ1nR36（サロンボード売上） store_official | ◯ | 1nR36 該当タブ（store_official／daily_new／stylist_flat）の別コード集計 vs 画面。完全一致＋重複・退職者・名寄せ漏れなし | Mac mini 代替案の選択 | P6 |
| H3 | 管理者 / 店舗一覧 | 全店総合技術売上 | 1 | スプシ1nR36（サロンボード売上） store_official | ◯ | 1nR36 該当タブ（store_official／daily_new／stylist_flat）の別コード集計 vs 画面。完全一致＋重複・退職者・名寄せ漏れなし | Mac mini 代替案の選択 | P6 |
| H4 | 管理者 / 店舗一覧 | 全店総合店販売上 | 1 | スプシ1nR36（サロンボード売上） store_official | ◯ | 1nR36 該当タブ（store_official／daily_new／stylist_flat）の別コード集計 vs 画面。完全一致＋重複・退職者・名寄せ漏れなし | Mac mini 代替案の選択 | P6 |
| H5 | 管理者 / 店舗一覧 | 全店売上単価 | 1 | スプシ1nR36（サロンボード売上） store_official | ◯ | 計算値。1nR36 の生の値（＋月末報告書の雇用形態）から別に計算 vs 画面 | Mac mini 代替案の選択 | P6 |
| H6 | 管理者 / 店舗一覧 | NPSスコア（全店） | 1 | スプシ1xSm2 タブ全店舗 | ◯ | 1xSm2 回答の別コード再集計 vs 画面（全期間・各月）。件数とスコアの組で完全一致 | — | P3 |
| HC1 | 管理者 / 店舗カード | 総売上 | 10 | スプシ1nR36（サロンボード売上） store_official | ◯ | 1nR36 該当タブ（store_official／daily_new／stylist_flat）の別コード集計 vs 画面。完全一致＋重複・退職者・名寄せ漏れなし | Mac mini 代替案の選択 | P6 |
| HC2 | 管理者 / 店舗カード | 総客数 | 10 | スプシ1nR36（サロンボード売上） store_official | ◯ | 1nR36 該当タブ（store_official／daily_new／stylist_flat）の別コード集計 vs 画面。完全一致＋重複・退職者・名寄せ漏れなし | Mac mini 代替案の選択 | P6 |
| HC3 | 管理者 / 店舗カード | 客単価 | 10 | スプシ1nR36（サロンボード売上） store_official | ◯ | 計算値。1nR36 の生の値（＋月末報告書の雇用形態）から別に計算 vs 画面 | Mac mini 代替案の選択 | P6 |
| HC4 | 管理者 / 店舗カード | 新規数 | 10 | スプシ1nR36（サロンボード売上） store_official | ◯ | 1nR36 該当タブ（store_official／daily_new／stylist_flat）の別コード集計 vs 画面。完全一致＋重複・退職者・名寄せ漏れなし | Mac mini 代替案の選択 | P6 |
| HC5 | 管理者 / 店舗カード | 次回予約率 | 10 | 月末報告書 1DXAa（スタッフ自己申告・L Messageフォーム） | ◯ | 月末報告書の別コード再集計 vs 画面。完全一致＋余分な行・重複・退職者の混入なし | — | P4 |
| SD1 | 管理者 /store/:id 店舗詳細 | 総売上 | 10 | スプシ1nR36（サロンボード売上） store_official | ◯ | 1nR36 該当タブ（store_official／daily_new／stylist_flat）の別コード集計 vs 画面。完全一致＋重複・退職者・名寄せ漏れなし | Mac mini 代替案の選択 | P6 |
| SD2 | 管理者 /store/:id 店舗詳細 | 総客数 | 10 | スプシ1nR36（サロンボード売上） store_official | ◯ | 1nR36 該当タブ（store_official／daily_new／stylist_flat）の別コード集計 vs 画面。完全一致＋重複・退職者・名寄せ漏れなし | Mac mini 代替案の選択 | P6 |
| SD3 | 管理者 /store/:id 店舗詳細 | 客単価 | 10 | 計算 | ◯ | 計算値。1nR36 の生の値（＋月末報告書の雇用形態）から別に計算 vs 画面 | Mac mini 代替案の選択 | P6 |
| SD4 | 管理者 /store/:id 店舗詳細 | 次回予約率 | 10 | 月末報告書 1DXAa | ◯ | 月末報告書の別コード再集計 vs 画面。完全一致＋余分な行・重複・退職者の混入なし | — | P4 |
| SD5 | 管理者 /store/:id 店舗詳細 | NPSスコア | 10 | 1xSm2 全店舗 | ◯ | 1xSm2 回答の別コード再集計 vs 画面（全期間・各月）。件数とスコアの組で完全一致 | — | P3 |
| SD6 | 管理者 /store/:id 店舗詳細 | NPS回答数 | 10 | 1xSm2 | ◯ | 1xSm2 回答の別コード再集計 vs 画面（全期間・各月）。件数とスコアの組で完全一致 | — | P3 |
| SD7 | 管理者 /store/:id 店舗詳細 | 回答者構成（推奨・中立・批判） | 10 | 1xSm2 | ◯ | 1xSm2 回答の別コード再集計 vs 画面（全期間・各月）。件数とスコアの組で完全一致 | — | P3 |
| SD8 | 管理者 /store/:id 店舗詳細 | スコア分布（0〜10） | 10 | 1xSm2 | ◯ | 1xSm2 回答の別コード再集計 vs 画面（全期間・各月）。件数とスコアの組で完全一致 | — | P3 |
| SD9 | 管理者 /store/:id 店舗詳細 | ファンくる 仕上がり | 10 | 1bbQT | × | 1bbQT の別コード再集計 vs 画面（4分類の値と件数） | 入り方確認・手作業なら取得×の扱い | P8 |
| SD10 | 管理者 /store/:id 店舗詳細 | ファンくる スタッフ | 10 | 1bbQT | × | 1bbQT の別コード再集計 vs 画面（4分類の値と件数） | 入り方確認・手作業なら取得×の扱い | P8 |
| SD11 | 管理者 /store/:id 店舗詳細 | ファンくる 空間 | 10 | 1bbQT | × | 1bbQT の別コード再集計 vs 画面（4分類の値と件数） | 入り方確認・手作業なら取得×の扱い | P8 |
| SD12 | 管理者 /store/:id 店舗詳細 | ファンくる 金額 | 10 | 1bbQT | × | 1bbQT の別コード再集計 vs 画面（4分類の値と件数） | 入り方確認・手作業なら取得×の扱い | P8 |
| SD13 | 管理者 /store/:id 店舗詳細 | 店舗内の月間表彰 | 10 | スプシ1nR36（サロンボード売上） stylist_flat ほか | ◯ | 1nR36 該当タブ（store_official／daily_new／stylist_flat）の別コード集計 vs 画面。完全一致＋重複・退職者・名寄せ漏れなし | Mac mini 代替案の選択 | P6 |
| SN1 | 管理者 /store/:id/nps | NPS（スタッフ別・クラス分類） | 10 | 1xSm2 | ◯ | 1xSm2 回答の別コード再集計 vs 画面（全期間・各月）。件数とスコアの組で完全一致 | — | P3 |
| SN2 | 管理者 /store/:id/nps | 回答者構成 | 10 | 1xSm2 | ◯ | 1xSm2 回答の別コード再集計 vs 画面（全期間・各月）。件数とスコアの組で完全一致 | — | P3 |
| SN3 | 管理者 /store/:id/nps | スコア分布 | 10 | 1xSm2 | ◯ | 1xSm2 回答の別コード再集計 vs 画面（全期間・各月）。件数とスコアの組で完全一致 | — | P3 |
| SL1 | 管理者 /staff スタッフ一覧 | 総売上 | 34 | スプシ1nR36（サロンボード売上） stylist_flat | ◯ | 1nR36 該当タブ（store_official／daily_new／stylist_flat）の別コード集計 vs 画面。完全一致＋重複・退職者・名寄せ漏れなし | Mac mini 代替案の選択 | P6 |
| SL2 | 管理者 /staff スタッフ一覧 | 次回予約 | 34 | 月末報告書 1DXAa | ◯ | 月末報告書の別コード再集計 vs 画面。完全一致＋余分な行・重複・退職者の混入なし | — | P4 |
| SL3 | 管理者 /staff スタッフ一覧 | 稼働率 | 34 | スプシ1nR36（サロンボード売上） stylist_flat＋月末報告書（雇用形態）＋utilizationRate. | ◯ | 計算値。1nR36 の生の値（＋月末報告書の雇用形態）から別に計算 vs 画面 | Mac mini 代替案の選択 | P6 |
| SL4 | 管理者 /staff スタッフ一覧 | NPSスコア | 34 | 1xSm2（名寄せ staffNameAlias） | ◯ | NPS-L1（人ごとの行の件数・スコア）で覆う。画面「NPSスコア」列が NPS-L1 の行と同じことを紐づけで保証 | 分母の扱い（紐づけでOKか） | P2 |
| SL5 | 管理者 /staff スタッフ一覧 | NPS件数 | 34 | 1xSm2（名寄せ staffNameAlias） | ◯ | NPS-L1 に紐づけ（NPS件数列） | 分母の扱い（紐づけでOKか） | P2 |
| SL6 | 管理者 /staff スタッフ一覧 | ファンくる | 34 | 1bbQT | × | 1bbQT の別コード再集計 vs 画面（4分類の値と件数） | 入り方確認・手作業なら取得×の扱い | P8 |
| SL7 | 管理者 /staff スタッフ一覧 | 総合点 | 34 | 計算（compositeScore.ts：NPS・ファンくる・次回予約など） | × | 計算値。1nR36 の生の値（＋月末報告書の雇用形態）から別に計算 vs 画面 | Mac mini 代替案の選択 | P6 |
| SL8 | 管理者 /staff スタッフ一覧 | 月末報告書の提出状況 | 34 | 月末報告書 1DXAa | ◯ | 月末報告書の別コード再集計 vs 画面。完全一致＋余分な行・重複・退職者の混入なし | — | P4 |
| SLs1 | スタッフ /staff スタッフ一覧 | NPSスコア | 34 | 1xSm2（名寄せ staffNameAlias） | ◯ | NPS-L2 に紐づけ（スタッフ版・NPSスコア列） | 分母の扱い（紐づけでOKか） | P2 |
| SLs2 | スタッフ /staff スタッフ一覧 | NPS件数 | 34 | 1xSm2（名寄せ staffNameAlias） | ◯ | NPS-L2 に紐づけ（スタッフ版・NPS件数列） | 分母の扱い（紐づけでOKか） | P2 |
| SLs3 | スタッフ /staff スタッフ一覧 | ファンくる | 34 | 1bbQT | × | 1bbQT の別コード再集計 vs 画面（4分類の値と件数） | 入り方確認・手作業なら取得×の扱い | P8 |
| SDt1 | 管理者 /staff/:store/:staff スタッフ詳細 | 総売上 | 34 | スプシ1nR36（サロンボード売上） stylist_flat | ◯ | 1nR36 該当タブ（store_official／daily_new／stylist_flat）の別コード集計 vs 画面。完全一致＋重複・退職者・名寄せ漏れなし | Mac mini 代替案の選択 | P6 |
| SDt2 | 管理者 /staff/:store/:staff スタッフ詳細 | 技術売上 | 34 | スプシ1nR36（サロンボード売上） stylist_flat | ◯ | 1nR36 該当タブ（store_official／daily_new／stylist_flat）の別コード集計 vs 画面。完全一致＋重複・退職者・名寄せ漏れなし | Mac mini 代替案の選択 | P6 |
| SDt3 | 管理者 /staff/:store/:staff スタッフ詳細 | 店販売上 | 34 | スプシ1nR36（サロンボード売上） stylist_flat | ◯ | 1nR36 該当タブ（store_official／daily_new／stylist_flat）の別コード集計 vs 画面。完全一致＋重複・退職者・名寄せ漏れなし | Mac mini 代替案の選択 | P6 |
| SDt4 | 管理者 /staff/:store/:staff スタッフ詳細 | 総客数 | 34 | スプシ1nR36（サロンボード売上） stylist_flat | ◯ | 1nR36 該当タブ（store_official／daily_new／stylist_flat）の別コード集計 vs 画面。完全一致＋重複・退職者・名寄せ漏れなし | Mac mini 代替案の選択 | P6 |
| SDt5 | 管理者 /staff/:store/:staff スタッフ詳細 | 客単価 | 34 | スプシ1nR36（サロンボード売上） stylist_flat | ◯ | 計算値。1nR36 の生の値（＋月末報告書の雇用形態）から別に計算 vs 画面 | Mac mini 代替案の選択 | P6 |
| SDt6 | 管理者 /staff/:store/:staff スタッフ詳細 | 次回予約率 | 34 | 月末報告書 1DXAa | ◯ | 月末報告書の別コード再集計 vs 画面。完全一致＋余分な行・重複・退職者の混入なし | — | P4 |
| SDt7 | 管理者 /staff/:store/:staff スタッフ詳細 | 稼働率 | 34 | stylist_flat＋月末報告書＋計算 | ◯ | 計算値。1nR36 の生の値（＋月末報告書の雇用形態）から別に計算 vs 画面 | Mac mini 代替案の選択 | P6 |
| SDt8 | 管理者 /staff/:store/:staff スタッフ詳細 | NPSスコア | 34 | 1xSm2／1bbQT | × | 1xSm2 回答の別コード再集計 vs 画面（全期間・各月）。件数とスコアの組で完全一致 | — | P3 |
| SDt9 | 管理者 /staff/:store/:staff スタッフ詳細 | 回答者構成 | 34 | 1xSm2／1bbQT | × | 1xSm2 回答の別コード再集計 vs 画面（全期間・各月）。件数とスコアの組で完全一致 | — | P3 |
| SDt10 | 管理者 /staff/:store/:staff スタッフ詳細 | スコア分布 | 34 | 1xSm2／1bbQT | × | 1xSm2 回答の別コード再集計 vs 画面（全期間・各月）。件数とスコアの組で完全一致 | — | P3 |
| SDt11 | 管理者 /staff/:store/:staff スタッフ詳細 | ファンくる 4分類 | 34 | 1bbQT | × | 1bbQT の別コード再集計 vs 画面（4分類の値と件数） | 入り方確認・手作業なら取得×の扱い | P8 |
| SDt12 | 管理者 /staff/:store/:staff スタッフ詳細 | 顧客満足度 | 34 | 1xSm2／1bbQT | × | 1xSm2 回答の別コード再集計 vs 画面（全期間・各月）。件数とスコアの組で完全一致 | — | P3 |
| SDt13 | 管理者 /staff/:store/:staff スタッフ詳細 | 総合点 | 34 | stylist_flat＋月末報告書＋計算 | ◯ | 計算値。1nR36 の生の値（＋月末報告書の雇用形態）から別に計算 vs 画面 | Mac mini 代替案の選択 | P6 |
| SDt14 | 管理者 /staff/:store/:staff スタッフ詳細 | 目標との差 | 34 | 月末報告書 1DXAa | ◯ | 月末報告書の別コード再集計 vs 画面。完全一致＋余分な行・重複・退職者の混入なし | — | P4 |
| SDs1 | スタッフ /staff/:store/:staff スタッフ詳細 | 重要指標 NPSスコア | 34 | 1xSm2／1bbQT | × | 1xSm2 回答の別コード再集計 vs 画面（全期間・各月）。件数とスコアの組で完全一致 | — | P3 |
| SDs2 | スタッフ /staff/:store/:staff スタッフ詳細 | 重要指標 次回予約 | 34 | 月末報告書 1DXAa | ◯ | 月末報告書の別コード再集計 vs 画面。完全一致＋余分な行・重複・退職者の混入なし | — | P4 |
| SDs3 | スタッフ /staff/:store/:staff スタッフ詳細 | 重要指標 稼働率 | 34 | stylist_flat＋月末報告書＋計算 | ◯ | 計算値。1nR36 の生の値（＋月末報告書の雇用形態）から別に計算 vs 画面 | Mac mini 代替案の選択 | P6 |
| SDs4 | スタッフ /staff/:store/:staff スタッフ詳細 | 顧客満足度（NPS・ファンくる） | 34 | 1bbQT | × | 1bbQT の別コード再集計 vs 画面（4分類の値と件数） | 入り方確認・手作業なら取得×の扱い | P8 |
| SDs5 | スタッフ /staff/:store/:staff スタッフ詳細 | 回答件数 | 34 | 1xSm2／1bbQT | × | 1xSm2 回答の別コード再集計 vs 画面（全期間・各月）。件数とスコアの組で完全一致 | — | P3 |
| SDs6 | スタッフ /staff/:store/:staff スタッフ詳細 | 個人売上（総売上・技術・店販・客数・客単価） | 34 | スプシ1nR36（サロンボード売上） stylist_flat | ◯ | 1nR36 該当タブ（store_official／daily_new／stylist_flat）の別コード集計 vs 画面。完全一致＋重複・退職者・名寄せ漏れなし | Mac mini 代替案の選択 | P6 |
| SV1 | 管理者 /survey アンケート一覧 | NPSスコア（店舗別） | 11 | 1xSm2 全店舗 | ◯ | NPS-S1 は人ごとの行だけ。店舗別NPSスコアが同じ行の集計と言えるかを確認して紐づけ（確認できなければ照合を足す） | 分母の扱い（紐づけでOKか） | P2 |
| SVs1 | スタッフ /survey アンケート一覧 | NPSスコア（店舗別） | 11 | 1xSm2 全店舗 | ◯ | 同上（スタッフ版） | 分母の扱い（紐づけでOKか） | P2 |
| SVD1 | 管理者 /survey/:storeId | NPSスコア | 10 | 1xSm2／1bbQT | × | 1xSm2 回答の別コード再集計 vs 画面（全期間・各月）。件数とスコアの組で完全一致 | — | P3 |
| SVD2 | 管理者 /survey/:storeId | 回答者構成 | 10 | 1xSm2／1bbQT | × | 1xSm2 回答の別コード再集計 vs 画面（全期間・各月）。件数とスコアの組で完全一致 | — | P3 |
| SVD3 | 管理者 /survey/:storeId | スコア分布 | 10 | 1xSm2／1bbQT | × | 1xSm2 回答の別コード再集計 vs 画面（全期間・各月）。件数とスコアの組で完全一致 | — | P3 |
| SVD4 | 管理者 /survey/:storeId | ファンくる 4分類 | 10 | 1xSm2／1bbQT | × | 1bbQT の別コード再集計 vs 画面（4分類の値と件数） | 入り方確認・手作業なら取得×の扱い | P8 |
| CO1 | 管理者 /counseling | 回答者数 | 1 | スプシ1nR36（サロンボード売上） counseling | × | counseling タブの再集計 vs 画面。選択肢ごと完全一致 | — | P7 |
| CO2 | 管理者 /counseling | 分類ごとの件数（16問・79選択肢） | 79 | スプシ1nR36（サロンボード売上） counseling | × | counseling タブの再集計 vs 画面。選択肢ごと完全一致 | — | P7 |
| COs1 | スタッフ /counseling | 回答者数 | 1 | スプシ1nR36（サロンボード売上） counseling | × | counseling タブの再集計 vs 画面。選択肢ごと完全一致 | — | P7 |
| COs2 | スタッフ /counseling | 分類ごとの件数（16問・79選択肢） | 79 | スプシ1nR36（サロンボード売上） counseling | × | counseling タブの再集計 vs 画面。選択肢ごと完全一致 | — | P7 |
| E1 | 管理者 /employment 雇用形態別売上 | 1人あたり月間平均売上 | 34 | stylist_flat＋月末報告書（雇用形態） | ◯ | 計算値。1nR36 の生の値（＋月末報告書の雇用形態）から別に計算 vs 画面 | Mac mini 代替案の選択 | P6 |
| E2 | 管理者 /employment 雇用形態別売上 | 期間合計 | 34 | stylist_flat＋月末報告書（雇用形態） | ◯ | 計算値。1nR36 の生の値（＋月末報告書の雇用形態）から別に計算 vs 画面 | Mac mini 代替案の選択 | P6 |
| E3 | 管理者 /employment 雇用形態別売上 | 順位 | 34 | stylist_flat＋月末報告書（雇用形態） | ◯ | 計算値。1nR36 の生の値（＋月末報告書の雇用形態）から別に計算 vs 画面 | Mac mini 代替案の選択 | P6 |
| N1 | 管理者 /next-reservation（＋個人ページ） | 次回予約率 | 未確定 | 月末報告書 1DXAa | ◯ | 月末報告書の別コード再集計 vs 画面。完全一致＋余分な行・重複・退職者の混入なし | — | P4 |
| N2 | 管理者 /next-reservation（＋個人ページ） | 連続月数（70%以下） | 未確定 | 月末報告書 1DXAa | ◯ | 月末報告書の別コード再集計 vs 画面。完全一致＋余分な行・重複・退職者の混入なし | — | P4 |
| N3 | 管理者 /next-reservation（＋個人ページ） | 面談対象 | 未確定 | 月末報告書 1DXAa | ◯ | 月末報告書の別コード再集計 vs 画面。完全一致＋余分な行・重複・退職者の混入なし | — | P4 |
| N4 | 管理者 /next-reservation（＋個人ページ） | 強化シート提出状況 | 未確定 | 強化シート 1CZPT gid355423816（L Messageフォーム244191） | ◯ | 強化シート（1CZPT）の別コード再集計 vs 画面（未照合の回答は件数のみ） | — | P7 |
| N5 | 管理者 /next-reservation（＋個人ページ） | 「2・1」の人数 | 未確定 | 強化シート 1CZPT gid355423816（L Messageフォーム244191） | ◯ | 強化シート（1CZPT）の別コード再集計 vs 画面（未照合の回答は件数のみ） | — | P7 |
| N6 | 管理者 /next-reservation（＋個人ページ） | 17問の項目別平均 | 未確定 | 強化シート 1CZPT gid355423816（L Messageフォーム244191） | ◯ | 強化シート（1CZPT）の別コード再集計 vs 画面（未照合の回答は件数のみ） | — | P7 |
| N7 | 管理者 /next-reservation（＋個人ページ） | 未照合の回答数 | 未確定 | 強化シート 1CZPT gid355423816（L Messageフォーム244191） | ◯ | 強化シート（1CZPT）の別コード再集計 vs 画面（未照合の回答は件数のみ） | — | P7 |
| T5 | 管理者 /auto-tasks | 取り込み時刻 | 1 | taskLog.ts | ◯ | 画面の「取り込み時刻」と taskLog.ts の最新取り込み時刻（分まで）。sync.task-snapshot の行と重ならない定義にする | — | P1 |
| K1 | 管理者 上部 データ点検パネル | データの新しさ・名寄せ漏れ・同名別人など | 未確定 | 月末報告書・stylist_flat・NPS | ◯ | データ点検パネルの各検出（鮮度・名寄せ漏れ・同名別人）を元データから別実装で再判定して画面の表示と一致 | — | P7 |
| R12 | 管理者 /recruit 採用 | そろい具合％（店ごと）＝（理想−あと）÷理想（社員＋パート合算） | 14 | 計算（R8 理想と R10 残り枠から）。理想未設定の店には％を出さない | ◯ | 店ごとの「そろい具合％」を R8（理想）・R10（残り枠）の別計算から求めて、画面の値と一致（理想未設定の店は％を出さない） | — | P1 |
| R13 | 管理者 開店タイムライン（新ページ） | 開店までの日数 | 1 | 計算（店舗マスタ openedOn と今日 Asia/Tokyo）。開店日が月だけのときは1日で入れ「◯月予定（日付は仮 | ◯ | 開店までの日数を storeMaster の開店日と今日（Asia/Tokyo）から別に計算して一致（開店日が月だけのときは1日扱い） | — | P1 |
| R14 | 管理者 開店タイムライン（新ページ） | 開店日 | 14 | Notion 店舗一覧の開店日（storeMaster.ts openedOn） | ◯ | 店ごとの開店日を Notion 店舗一覧（storeMaster.ts）と画面で完全一致 | — | P1 |
| R18 | 管理者 /recruit 採用の店の窓 | 席数・理想社員・理想パート（保存記録） | 店舗ごと | 保存記録の最後のsavedとNotion店舗一覧の今の値 | × | R18：保存記録の最後の saved と Notion 店舗一覧の今の値（席数・理想社員・理想パート）。記録が無い・URL未設定は nodata、記録0行は match。保存後に Notion で直した列は比べない（items.csv の規則どおり） | GAS doGet 追加の承認・反映待ち時間 | P10 |


行数の内訳：P1=4、P2=6、P3=17、P4=10、P5=23、P6=30、P7=9、P8=9、P9=13、P10(R18)=1、合計122。取得◯83・×39（R18含む。×39の内訳：手作業13＝D1〜D12・A3、ファンくる系19（P8の9＋P3内の混在9＋SL7）、カウンセリング4、adset_meta 2＝A1・AC1、R18）。

## 3. グループ別（元データ・検証方法が同じ単位）


### P1 Notion系の小さい追加（既存syncの写しで足りる）（4項目）
- **既存syncで取得済みか**：あり。sync-tasks（11・41分／GAS 30分起動）が Notion を storeMaster.ts・taskLog.ts・recruitSummary.json に写している
- **障害・PII・要判断**：なし。ロジックは画面と別に書く。画面に目印（data-verify）を足すPR（見た目は変えない）が要る

### P2 NPS-L1/L2/S1への紐づけ（分母は減らさない）（6項目）
- **既存syncで取得済みか**：画面がその場で 1xSm2（gviz）を読む。リポの写しは名簿 staffMaster.ts（sync-staff）だけ。NPS-L1/L2 の照合コードは 1xSm2・1DXAa を匿名で読めている（事実）
- **障害・PII・要判断**：分母の扱い（6行は新IDを増やさず NPS-L1/L2/S1 に紐づけ）は佑馬さんの判断待ち（ロードマップ #2）。NPS-L1/L2/S1 自体が今は照合×（全期間のスタッフ一覧で画面47行・再集計41行が不一致）なので、先にそれを解く

### P3 NPS（1xSm2）系の店・人・アンケート画面（17項目）
- **既存syncで取得済みか**：リポの定時syncでは取っていない。画面がその場で 1xSm2（gviz）／1bbQT を読む。nps.ts は 1xSm2 全店舗タブと月末報告書を匿名で読める（事実）。名簿は sync-staff
- **障害・PII・要判断**：先に NPS-L1/L2/S1 の不一致（47行対41行）を解く。名簿が staffMaster（sync-staff の最新 12/1。live Notion ではない）。PII：スタッフ名は照合キーにだけ使い出力しない。同名別人・名寄せ表（staffNameAlias）が画面と同じ正本の場合、名寄せの誤りは照合で拾えない

### P4 月末報告書（1DXAa）系（10項目）
- **既存syncで取得済みか**：リポの定時syncでは取っていない。画面がその場で 1DXAa を読む（回答フォーム由来）。nps.ts は 1DXAa gid505478524 を匿名で読める（事実）
- **障害・PII・要判断**：PII（スタッフ名）はキーのみ。月末報告書は自己申告フォームで、提出遅れは「元データ側の遅れ」で照合不一致ではない（取得・検知側の扱いを決める）。N1〜N3 は展開数が未確定（画面でどう数えるか定義が先）

### P5 広告（1z5JU：Meta→SyncWith／L Message）系（23項目）
- **既存syncで取得済みか**：リポの定時syncでは取っていない。画面がその場で 1z5JU（gviz）を読む。シート自体は Meta→SyncWith／L Message集計2:00 が更新。12/2 12:35 に匿名で読めて最新日 monet・lmessage=12/2、adset_meta=12/1（事実）
- **障害・PII・要判断**：AC1・AG1 は展開数が未確定（列数・日数の定義が先）。AF2 は警告ロジックを別実装で再計算する。照合の範囲は「画面 vs シート」。「シート vs Meta 本体」は META_ACCESS_TOKEN が GitHub にあるか未確認（main のどの workflow も使っていない）で、やるなら鍵を佑馬さんが入れる必要あり（範囲を決める判断）。A1・A2 は adset_meta が 12/1 止まりで取得×

### P6 サロンボード売上（1nR36：Mac mini）系（30項目）
- **既存syncで取得済みか**：リポの定時syncでは取っていない。画面がその場で 1nR36（gviz）を読む。シートは Mac mini の salonboard-scraper（launchd 毎朝7:30）→Drive→GAS（8:54・毎時）が更新
- **障害・PII・要判断**：取得・継続は Mac mini 依存（セッション切れ・CAPTCHA・再起動で人手）。代替案は佑馬さんが選ぶ（ロードマップ #7）。PII：stylist_flat はスタッフ名入り、HPB・売上の生ファイルは外に出さない。「月単位シート」は日次更新を確かめにくい

### P7 強化シート・カウンセリング・データ点検（9項目）
- **既存syncで取得済みか**：リポの定時syncでは取っていない。画面がその場で 1CZPT／1DXAa／1nR36 counseling を読む。CO系は「入り方が推定・未確認」
- **障害・PII・要判断**：N4〜N7 は展開数未確定。CO1・CO2・COs1・COs2 は元データの入り方が推定・未確認（先に確かめる）。K1 は検出の種類が未確定（定義が先）。回答は個人情報になり得るので件数・分類だけ比べる

### P8 ファンくる（1bbQT）系（9項目）
- **既存syncで取得済みか**：リポの定時syncでは取っていない。画面がその場で 1bbQT を読む。最新日 11/18（事実）。入り方（PDF由来の手入力か）は未確認
- **障害・PII・要判断**：取得×のまま（最新日 11/18、毎日の自動取得を確認できない）。入り方の確認と、自動化できない場合の扱い（手作業なら取得×）は佑馬さんの判断。SL7（総合点）はファンくるを含むため同じ理由で×

### P9 店舗診断の手作業13項目（13項目）
- **既存syncで取得済みか**：なし。client/src/data/adsDiagnosis/2026-11-29.ts を手で作ってPRで切り替え（A3 はコード内定数）
- **障害・PII・要判断**：手作業のため取得×（自動化が先）。D6 は GitHub Actions の IP から HPB が取れるか未検証。D8 は Clarity をブラウザで目視していて API で取れるか未調査（取れなければこの1項目が全体を止める）。D1・D5・D9・D10 は Meta 読み取り鍵（GitHub secret）が要る＝佑馬さんが入力。A3 は費用の元データを決めるか、定数を設定ファイル化して手作業扱いを外すかの判断。HPB 生HTMLにはスタイリスト名が含まれるので外に出さない

### P10 R18 理想人数の保存記録（1項目）
- **既存syncで取得済みか**：なし（GAS が保存記録タブに書く。画面・照合側に読み先 URL がまだ無い）
- **障害・PII・要判断**：GAS が保存記録を GET（doGet）で返す設計が先（GAS への変更なので承認が要る）。それまで照合は nodata。反映を30分待ちにしてよいか・Notion の店舗一覧への書き込み権限も未決


### 全グループ共通（事実）
- 画面を読むには、各画面に `data-verify-*` の目印を足す表示だけのPRが要る。目印が今ある画面：Recruit(23)・AdsDiagnosis(22)・StaffList(18)・AutoTasks(11)・OpenTimeline(9)・Ads(9)・SurveyList(6)・GbpDetail(6)ほか。**目印が0の画面：StoreDetail・StaffDetail・SurveyDetail・Counseling・NextReservationBoost(Person)・NpsOverview**（grep で data-verify／data-testid が0件）。
- 項目を足すたびに、項目台帳の更新と、リポ内の「99件」を固定したテスト（`server/idealSync.test.ts:402`、`server/verifyIssueClose.test.ts:93` ほか）の更新が要る。期待件数は `VERIFY_ROW_IDS` から取るので、増やすと自動クローズ（closeRecovered）の条件も広がる。
- 照合は GitHub Actions の `verify.yml`（timeout 40分、今の所要は約2分20秒）。行を約120増やし、スタッフ34人×期間をPlaywrightで読む項目が増えるので、所要の伸びは**推定**で5〜15分。8:17〜8:30 のマージ・デプロイは避ける。
- Notion 本体・Meta本体・GAS は触らない決まり。シートの匿名読みで足りる範囲から始める。

## 4. 作る順番と作業日数（すべて推定）

並べ方：①ブロッカーが無く点数に効く小さいもの→②大きい塊（継続の7日が最も遅くなる Mac mini 系は早めに着手）→③判断待ちが絡むもの→④一番重い手作業。**継続は照合◯になった日から7日**かかるので、長い尾の P6・P9 は早く照合を始める。P9 の可否調査（D6 を Actions の IP から読めるか、D8 を API で取れるか）は読み取りだけでよく、**最初の週に並行して**できる。

| 順 | グループ | 項目数 | 作業日数（推定） | 1日あたりの項目数 | 前提・待ち |
|---|---|---|---|---|---|
| 1 | §1 の G/T 独立化＋P1 | 9＋4 | 1.5 | 8.7 | なし（画面は変えない）。ロードマップ #8（照合PRは自動マージでよいか）の確認があれば早い |
| 2 | P5 広告 | 23 | 4 | 5.8 | AC1・AG1 の展開数の定義。Meta本体まで見るかの判断（見ないならシートまで） |
| 3 | P6 サロンボード売上 | 30 | 5 | 6.0 | 照合は今すぐ可。取得・継続は Mac mini 代替案（#7）。stylist_flat の名前はキーのみ |
| 4 | NPS-L1/L2/S1 の不一致解消＋P3＋P2 | 3＋17＋6 | 1＋2.5＋0.5＝4 | 5.8 | P2 は分母の扱いの判断（#2）。P3 は不一致解消後 |
| 5 | P4 月末報告書 | 10 | 1.5 | 6.7 | N1〜N3 の展開数の定義 |
| 6 | P8 ファンくる | 9 | 1.5 | 6.0 | 入り方の確認（取得×のままになる可能性） |
| 7 | P7 強化シート・カウンセリング・点検 | 9 | 3 | 3.0 | 元データの入り方確認、N4〜N7・K1 の展開数・種類の定義 |
| 8 | P10 R18 | 1 | 1 | 1.0 | GAS の doGet 設計と承認（GAS変更）。それまで nodata |
| 9 | P9 店舗診断の手作業 | 13 | 12 | 1.1 | Meta 鍵・Clarity 鍵・D6/D8 の可否・A3 の判断。取得の自動化から |
| 合計 | | 134（＋§1の12のうち上の行に含めたもの） | **約33.5日** | | |

- 合計は、ロードマップ（当時の作業計画メモ） の合計（A1.5＋B5＋C5＋D4＋E5＋F12＝32.5日）に、R18 1日と NPS不一致解消1日を足し、B を P2・P3・P4・P8 に分けて見積り直した差（B 5日→6日）で+1日の33.5日。**どれも推定**。ロードマップが置いた1/12ごろ（早ければ1/3、2月にずれることもある）と整合する。
- 同じ順を上から直列に進めた場合の日数。並行すれば短くなるが、作る担当は主に1人（推定）。
- 検知用の「元データの新しさ」行（sheet ごと、sync.* と同じ形）は各グループの日数に含めた（推定：各0.5日前後）。

## 5. 4条件ごとに、149項目すべてが通るために要るもの

出典：ロードマップ（当時の作業計画メモ）（§0・§2②・§4）、2026-12-02 12:57 JST の数え直し表（本ディレクトリの items.csv） と scorecard.csv の根拠欄、Mac mini 代替案の検討メモ（非公開）、scripts/verify/items.ts・verify.yml・closeRecovered.ts、要件定義ぼっとの12/2の判定（継続の起算）。**正式な条件文（要件定義 v0.2 の本文）はリポにも無く、未確認**。下は、これらの文書が実際に使っている定義。

| 条件 | 使われている定義 | いまの数 | 149すべてに要るもの |
|---|---|---|---|
| 照合 | 画面の計算関数を使わない別コードで、元データから数え直して画面と比べる。広い定義（11/30）＝件数一致に加え、余分な行・同じ人の重複・退職者が混ざらないこと。本番の定時（8:22）で実行され、不一致を作るテストがある。一致のルールを緩めない。 | 15/149 | 134項目で足りない：§1の12、§2の122。うち G/T の9は画面関数の import 外し、NPS 3は不一致解消 |
| 取得 | その日（12/2）の定時実行が人手なしで成功し、値の日付が当日または元データの最新。連続回数は根拠にしない。手作業（D群・A3）は×。Mac mini 由来は、CAPTCHA・再起動の人手が7日連続でないことを継続の条件に入れる（判断4）。 | 107/148（R18 を入れて 107/149） | ×の42（＝手作業13、ファンくる系19、カウンセリング4、adset_meta 2＝A1・AC1、NPS 3、R18）を◯にする。D群の取得自動化、ファンくるの入り方の確認と自動化（できなければ×のまま）、CO系の元データ確認、adset_meta の鮮度、sync-staff の12/2分、R18 の読み先 |
| 検知 | 止まり・ずれを自動（Issue・メール）で知らせる仕組みが本番で動くのを確認した状態。 | 0/149 | ①Issue #77 が 12/3 8:22 の実行（workflow_dispatch・全一致）で自動クローズ、12/3 9:46 に誤メール「検知停止 unreadable」が来ないことの確認（これで現行99行の検知が◯になる見込み・推定）。②122項目は照合行を足すと同じ Issue 経路に乗る（推定）が、元データの止まり（取得側）は項目ごとの鮮度行（Mac mini の daily_new・store_official の最新日、各シートの最新日）を足さないと知らせられない。③R18 は読み先が決まるまで nodata |
| 継続 | 手作業ゼロの日が7日連続（要件定義ぼっと12/2：手動起動は1日目に数えない・定時で初めて動いた日から数える・1日欠けたらその項目は1日目から）。検知が◯でないと起算できない。 | 0/149 | 項目ごとに「照合◯・取得◯・検知◯がそろった日」から7日。最短完了日は最後の項目の照合◯の日＋7日。ロードマップの目安は 2027-01-12 ごろ（推定。早ければ1/3、年末年始・D6/D8・Mac mini・Meta鍵で遅れうる） |
| 4条件すべて◯ | 上の4つがそろった項目 | 0/149 | 上記すべて |

## 6. 佑馬さんの判断が要るもの（まとめ）
1. 「残り50項目」は実際には 122項目（照合行がまだ無い）＋12項目（行はあるが照合◯でない）＝134項目。この読みで進めてよいか（狭めない方針なので、広い読みで進める前提）。
2. **P2（6項目）の分母の扱い**：SL4・SL5・SLs1・SLs2・SV1・SVs1 を新しい照合を作らず NPS-L1/L2/S1 に紐づけるだけでよいか（ロードマップ #2。回答の有無は未確認）。
3. **P6 Mac mini 代替案**（#7：案1 別マシンのブラウザ／案2 Actions／案3b 外部サービス、または Mac mini のまま）。サロンボード系30項目の取得・継続を決める。
4. **P8 ファンくる**：1bbQT の入り方（手入力か）。手入力なら取得は×のまま。
5. **P9 店舗診断**：Meta 読み取り鍵を GitHub secret に置く（鍵は佑馬さん本人が入力）／Clarity API の鍵を発行する／A3 HPB費用の元データを決める／D6・D8 が取れないときの扱い。
6. **P5 の範囲**：「画面 vs シート」まででよいか、「シート vs Meta本体」まで見るか。
7. **P10 R18**：GAS に doGet（保存記録を GET で返す）を足す承認、反映を30分待ちにしてよいか。
8. 照合PRを自動マージ（表示も数字も変えない）にしてよいか（ロードマップ #8。要件定義ぼっとの確認事項で、佑馬さんに聞くかは未決）。
9. ほか、P1 以外の定義の決め事（要件定義ぼっとと相談で足りる見込み・推定）：AC1・AG1・N1〜N7・K1 の展開数・種類、T5 と sync.task-snapshot の関係。

## 7. 承認済み80項目の項目別表（2026-12-02 22:01 JST、読み取りのみ）

佑馬さんが進めてよいとした80項目（G1〜G5・T1〜T4（PR #84 の対象）、T5、R12〜R14、広告21＝P5から AC1・AG1 を除く、サロンボード30＝P6、月末報告書7＝P4から N1〜N3 を除く、ファンくる9＝P8）。コード・PR・GAS・Notion・Sheets への書き込みはしていない。名前は出していない。

origin/main は 12/2 21:34 JST の fd80f9e のまま（PR #84 は未マージ。この追記では PR の中身は見ていない）。

### 7.1 シートの匿名確認（シートIDごとに1回、件数のみ）

2026-12-02 22:00 ごろ JST に、アプリと同じ URL で鍵なし GET。本文は保存せず、件数とトークン種類だけ残した（値・氏名は出さない）。他タブは今回取っていない。

| シート | 取ったURLの種類 | HTTP | 行 | 列 | 判定 |
|---|---|---|---|---|---|
| 1z5JU（広告。タブ monet を1回） | gviz csv | 200 | 5642 | 16 | 読めた |
| 1nR36（サロンボード。タブ store_official を1回） | gviz csv | 200 | 131 | 12 | 読めた |
| 1DXAa（月末報告書。gid 505478524 を1回） | export csv | 200 | 279 | 21 | 読めた |
| 1bbQT（ファンくる。デフォルトタブを1回） | gviz csv | 200 | 95 | 11 | 読めた |

リポ写し（gbpHistory.ts / taskLog.ts / storeMaster.ts / recruitSummary.json）は鍵不要（リポ内の定数）。

**今すぐ作れる（Y）は 36 / 80。作れない（N）は 44 / 80。** N はすべて「画面側の値を、いまの目印では読めない」。ソースが鍵なしで読めない項目は 0。N の項目も、目印を足す表示だけの直し（見た目は変えない）が同じPRまたは先行PRに入れば、ソース側の照合は書ける（推定）。

Y の 36：G1、G2、G3、G4、G5、T1、T2、T3、T4、T5、R13、R14、A1、A2、A4、A5、A6、A10、A11、A12、A13、AK1、AK2、AK3、AK4、AK5、AK6、AK7、AK8、AK9、AF1、AF2、AF3、A7、A8、A9。

### 7.2 80項目

共通の約束：照合は画面の計算関数を import しない。一致のルールは緩めない。結果とログに出してよいのは項目ID・状態・件数・時刻だけ。

| 項目ID | 比べる元データ | 画面コードから独立した読み方 | 照合で比べるもの | テスト方法 | 取得（合格で点数は上がるか） | 今すぐ作れるか |
|---|---|---|---|---|---|---|
| G1 | リポ写し client/src/data/gbpHistory.ts（Notion DB_monet GBP公開履歴の写し。sync-tasks が更新） | 写しを直接読む。gbpSummary.summarize は import しない。別に件数・最終時刻・状態を計算する | 院ごとの投稿数。整数の完全一致 | 写しのfixtureで不一致を作るテスト ＋ 本番のリポ写しとの dry-run（画面の集計関数は import しない。名前は出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | Y。写しはリポ内。画面は GbpDetail の data-verify-posts / photos / last-post / last-photo / state で読める |
| G2 | リポ写し client/src/data/gbpHistory.ts（Notion DB_monet GBP公開履歴の写し。sync-tasks が更新） | 写しを直接読む。gbpSummary.summarize は import しない。別に件数・最終時刻・状態を計算する | 院ごとの写真数。整数の完全一致 | 写しのfixtureで不一致を作るテスト ＋ 本番のリポ写しとの dry-run（画面の集計関数は import しない。名前は出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | Y。写しはリポ内。画面は GbpDetail の data-verify-posts / photos / last-post / last-photo / state で読める |
| G3 | リポ写し client/src/data/gbpHistory.ts（Notion DB_monet GBP公開履歴の写し。sync-tasks が更新） | 写しを直接読む。gbpSummary.summarize は import しない。別に件数・最終時刻・状態を計算する | その範囲で最後に公開した投稿の時刻。日本時間の分まで一致。両方無しなら一致 | 写しのfixtureで不一致を作るテスト ＋ 本番のリポ写しとの dry-run（画面の集計関数は import しない。名前は出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | Y。写しはリポ内。画面は GbpDetail の data-verify-posts / photos / last-post / last-photo / state で読める |
| G4 | リポ写し client/src/data/gbpHistory.ts（Notion DB_monet GBP公開履歴の写し。sync-tasks が更新） | 写しを直接読む。gbpSummary.summarize は import しない。別に件数・最終時刻・状態を計算する | その範囲で最後に公開した写真の時刻。日本時間の分まで一致。両方無しなら一致 | 写しのfixtureで不一致を作るテスト ＋ 本番のリポ写しとの dry-run（画面の集計関数は import しない。名前は出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | Y。写しはリポ内。画面は GbpDetail の data-verify-posts / photos / last-post / last-photo / state で読める |
| G5 | リポ写し client/src/data/gbpHistory.ts（Notion DB_monet GBP公開履歴の写し。sync-tasks が更新） | 写しを直接読む。gbpSummary.summarize は import しない。別に件数・最終時刻・状態を計算する | その範囲で計算した状態の文言。前後空白を除いて完全一致 | 写しのfixtureで不一致を作るテスト ＋ 本番のリポ写しとの dry-run（画面の集計関数は import しない。名前は出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | Y。写しはリポ内。画面は GbpDetail の data-verify-posts / photos / last-post / last-photo / state で読める |
| T1 | リポ写し client/src/data/taskLog.ts（Notion DB_monet 自動タスク実行記録の写し。sync-tasks が更新） | 写しを直接読む。taskSummary.summarizeTasks は import しない。別に最終記録・状態・件数理由・次の予定を計算する | タスクごとの最後の記録時刻。日本時間の分まで一致。両方無しなら一致 | 写しのfixtureで不一致を作るテスト ＋ 本番のリポ写しとの dry-run（画面の集計関数は import しない。名前は出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | Y。写しはリポ内。画面は AutoTasks の data-verify-at / state / count / reason / next で読める |
| T2 | リポ写し client/src/data/taskLog.ts（Notion DB_monet 自動タスク実行記録の写し。sync-tasks が更新） | 写しを直接読む。taskSummary.summarizeTasks は import しない。別に最終記録・状態・件数理由・次の予定を計算する | その範囲で計算した状態の文言。前後空白を除いて完全一致 | 写しのfixtureで不一致を作るテスト ＋ 本番のリポ写しとの dry-run（画面の集計関数は import しない。名前は出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | Y。写しはリポ内。画面は AutoTasks の data-verify-at / state / count / reason / next で読める |
| T3 | リポ写し client/src/data/taskLog.ts（Notion DB_monet 自動タスク実行記録の写し。sync-tasks が更新） | 写しを直接読む。taskSummary.summarizeTasks は import しない。別に最終記録・状態・件数理由・次の予定を計算する | 件数は整数の完全一致、理由は空白を除いて完全一致。出ていなければ両方無しで一致 | 写しのfixtureで不一致を作るテスト ＋ 本番のリポ写しとの dry-run（画面の集計関数は import しない。名前は出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | Y。写しはリポ内。画面は AutoTasks の data-verify-at / state / count / reason / next で読める |
| T4 | リポ写し client/src/data/taskLog.ts（Notion DB_monet 自動タスク実行記録の写し。sync-tasks が更新） | 写しを直接読む。taskSummary.summarizeTasks は import しない。別に最終記録・状態・件数理由・次の予定を計算する | 次の予定時刻。日本時間の分まで一致。両方無しなら一致 | 写しのfixtureで不一致を作るテスト ＋ 本番のリポ写しとの dry-run（画面の集計関数は import しない。名前は出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | Y。写しはリポ内。画面は AutoTasks の data-verify-at / state / count / reason / next で読める |
| T5 | リポ写し client/src/data/taskLog.ts（Notion DB_monet 自動タスク実行記録の写し。sync-tasks が更新） | 写しの取り込み時刻（TASK_LOG_SYNCED_AT 相当）を直接読む。画面の集計は使わない。sync.task-snapshot の行と定義を混ぜない | 画面の取り込み時刻と写しの取り込み時刻（分まで）。両方無しなら一致 | 写しのfixtureで不一致を作るテスト ＋ 本番のリポ写しとの dry-run（画面の集計関数は import しない。名前は出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | Y。写しはリポ内。画面ルートの data-verify-synced で読める |
| R12 | リポ写し storeMaster.ts（席数・理想）と recruitSummary.json（在籍・採用予定）。ともに sync-tasks | 既存の独立計算（scripts/verify/recruit.ts の R8・R10）から％を求める。画面の集計関数は import しない | 店ごとのそろい具合％＝（理想−あと）÷理想（社員＋パート合算）。理想未設定の店は％なし。完全一致 | 写しのfixtureで不一致を作るテスト ＋ 本番のリポ写しとの dry-run（画面の集計関数は import しない。名前は出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | N。％自体の data-verify が無い（ideal・remaining はある）。MeterButton に出ている数字を照合ジョブは今読めない |
| R13 | リポ写し storeMaster.ts の openedOn。sync-tasks | 開店日と今日（Asia/Tokyo）から日数を別に計算。画面コードは import しない | 開店までの日数。開店日が月だけのときは1日扱い。完全一致 | 写しのfixtureで不一致を作るテスト ＋ 本番のリポ写しとの dry-run（画面の集計関数は import しない。名前は出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | Y。写しはリポ内。OpenTimeline の data-verify-days で読める |
| R14 | リポ写し storeMaster.ts の openedOn。sync-tasks | 写しの開店日を直接読む。画面コードは import しない | 店ごとの開店日。完全一致（無しは none） | 写しのfixtureで不一致を作るテスト ＋ 本番のリポ写しとの dry-run（画面の集計関数は import しない。名前は出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | Y。写しはリポ内。OpenTimeline の data-verify-opened-on で読める |
| A1 | スプシ 1z5JU-Onf6wiqydFUeYYoQ0czXByyZbqH4JODWkYh6Ts タブ adset_meta（1日予算） | 匿名 gviz（tqx=out:csv）。useAdsData は import しない。タブから別に集計する。今回のスポットチェックは monet タブ1回（200・5642行）。lmessage / adset_meta は同じシートIDで 12/2 12:50 に匿名読了（事実）。名前は出さない | 店舗別の1日予算を adset_meta から別集計し、画面の行と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ×（12/2 scorecard。adset_meta の最新が12/1。当日分の取得成功は言えない）。照合が通れば照合+1。取得は照合合格だけでは上がらない。4条件すべて◯も上がらない | Y。画面の目印はある。ソースは同じ 1z5JU の adset_meta（鍵なし）。ただし今回は monet タブだけ取得。12/2 に adset_meta は読めていた（最新日は12/1） |
| A2 | スプシ 1z5JU-Onf6wiqydFUeYYoQ0czXByyZbqH4JODWkYh6Ts タブ monet（消化額） | 匿名 gviz（tqx=out:csv）。useAdsData は import しない。タブから別に集計する。今回のスポットチェックは monet タブ1回（200・5642行）。lmessage / adset_meta は同じシートIDで 12/2 12:50 に匿名読了（事実）。名前は出さない | 店舗別の消化額を monet から別集計し、画面と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | Y。シートは鍵なしで読めた。画面は Ads.tsx の verifyMark（data-verify-id / slot / value）で読める |
| A4 | スプシ 1z5JU-Onf6wiqydFUeYYoQ0czXByyZbqH4JODWkYh6Ts タブ lmessage（LINE登録） | 匿名 gviz（tqx=out:csv）。useAdsData は import しない。タブから別に集計する。今回のスポットチェックは monet タブ1回（200・5642行）。lmessage / adset_meta は同じシートIDで 12/2 12:50 に匿名読了（事実）。名前は出さない | 店舗別の LINE 登録を lmessage の期間増分から別集計し、画面と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | Y。シートは鍵なしで読めた。画面は Ads.tsx の verifyMark（data-verify-id / slot / value）で読める |
| A5 | スプシ 1z5JU-Onf6wiqydFUeYYoQ0czXByyZbqH4JODWkYh6Ts タブ monet と lmessage（計算：消化÷LINE） | 匿名 gviz（tqx=out:csv）。useAdsData は import しない。タブから別に集計する。今回のスポットチェックは monet タブ1回（200・5642行）。lmessage / adset_meta は同じシートIDで 12/2 12:50 に匿名読了（事実）。名前は出さない | 計算値。シートの生の値から別に計算 vs 画面（0除算の表示も同じ） | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | Y。シートは鍵なしで読めた。画面は Ads.tsx の verifyMark（data-verify-id / slot / value）で読める |
| A6 | スプシ 1z5JU-Onf6wiqydFUeYYoQ0czXByyZbqH4JODWkYh6Ts タブ monet（リード） | 匿名 gviz（tqx=out:csv）。useAdsData は import しない。タブから別に集計する。今回のスポットチェックは monet タブ1回（200・5642行）。lmessage / adset_meta は同じシートIDで 12/2 12:50 に匿名読了（事実）。名前は出さない | 店舗別リードを monet から別集計し、画面と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | Y。シートは鍵なしで読めた。画面は Ads.tsx の verifyMark（data-verify-id / slot / value）で読める |
| A10 | スプシ 1z5JU-Onf6wiqydFUeYYoQ0czXByyZbqH4JODWkYh6Ts タブ monet（計算：CPL） | 匿名 gviz（tqx=out:csv）。useAdsData は import しない。タブから別に集計する。今回のスポットチェックは monet タブ1回（200・5642行）。lmessage / adset_meta は同じシートIDで 12/2 12:50 に匿名読了（事実）。名前は出さない | 計算値（CPL）。シートから別に計算 vs 画面 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | Y。シートは鍵なしで読めた。画面は Ads.tsx の verifyMark（data-verify-id / slot / value）で読める |
| A11 | スプシ 1z5JU-Onf6wiqydFUeYYoQ0czXByyZbqH4JODWkYh6Ts タブ monet（CTR） | 匿名 gviz（tqx=out:csv）。useAdsData は import しない。タブから別に集計する。今回のスポットチェックは monet タブ1回（200・5642行）。lmessage / adset_meta は同じシートIDで 12/2 12:50 に匿名読了（事実）。名前は出さない | 店舗別 CTR を monet から別集計し、画面と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | Y。シートは鍵なしで読めた。画面は Ads.tsx の verifyMark（data-verify-id / slot / value）で読める |
| A12 | スプシ 1z5JU-Onf6wiqydFUeYYoQ0czXByyZbqH4JODWkYh6Ts タブ monet（CPC） | 匿名 gviz（tqx=out:csv）。useAdsData は import しない。タブから別に集計する。今回のスポットチェックは monet タブ1回（200・5642行）。lmessage / adset_meta は同じシートIDで 12/2 12:50 に匿名読了（事実）。名前は出さない | 店舗別 CPC を monet から別集計し、画面と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | Y。シートは鍵なしで読めた。画面は Ads.tsx の verifyMark（data-verify-id / slot / value）で読める |
| A13 | スプシ 1z5JU-Onf6wiqydFUeYYoQ0czXByyZbqH4JODWkYh6Ts タブ monet（フリーク日平均） | 匿名 gviz（tqx=out:csv）。useAdsData は import しない。タブから別に集計する。今回のスポットチェックは monet タブ1回（200・5642行）。lmessage / adset_meta は同じシートIDで 12/2 12:50 に匿名読了（事実）。名前は出さない | 店舗別フリーク（日平均）を monet から別集計し、画面と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | Y。シートは鍵なしで読めた。画面は Ads.tsx の verifyMark（data-verify-id / slot / value）で読める |
| AK1 | スプシ 1z5JU-Onf6wiqydFUeYYoQ0czXByyZbqH4JODWkYh6Ts タブ monet / lmessage（求人・エリア別） | 匿名 gviz（tqx=out:csv）。useAdsData は import しない。タブから別に集計する。今回のスポットチェックは monet タブ1回（200・5642行）。lmessage / adset_meta は同じシートIDで 12/2 12:50 に匿名読了（事実）。名前は出さない | 求人エリア別の1日予算を別集計し、画面と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | Y。シートは鍵なしで読めた。画面は Ads.tsx の verifyMark（data-verify-id / slot / value）で読める |
| AK2 | スプシ 1z5JU-Onf6wiqydFUeYYoQ0czXByyZbqH4JODWkYh6Ts タブ monet / lmessage（求人・エリア別） | 匿名 gviz（tqx=out:csv）。useAdsData は import しない。タブから別に集計する。今回のスポットチェックは monet タブ1回（200・5642行）。lmessage / adset_meta は同じシートIDで 12/2 12:50 に匿名読了（事実）。名前は出さない | 求人エリア別の消化額を別集計し、画面と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | Y。シートは鍵なしで読めた。画面は Ads.tsx の verifyMark（data-verify-id / slot / value）で読める |
| AK3 | スプシ 1z5JU-Onf6wiqydFUeYYoQ0czXByyZbqH4JODWkYh6Ts タブ monet / lmessage（求人・エリア別） | 匿名 gviz（tqx=out:csv）。useAdsData は import しない。タブから別に集計する。今回のスポットチェックは monet タブ1回（200・5642行）。lmessage / adset_meta は同じシートIDで 12/2 12:50 に匿名読了（事実）。名前は出さない | 求人エリア別の LINE 登録を別集計し、画面と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | Y。シートは鍵なしで読めた。画面は Ads.tsx の verifyMark（data-verify-id / slot / value）で読める |
| AK4 | スプシ 1z5JU-Onf6wiqydFUeYYoQ0czXByyZbqH4JODWkYh6Ts タブ monet / lmessage（求人・エリア別） | 匿名 gviz（tqx=out:csv）。useAdsData は import しない。タブから別に集計する。今回のスポットチェックは monet タブ1回（200・5642行）。lmessage / adset_meta は同じシートIDで 12/2 12:50 に匿名読了（事実）。名前は出さない | 求人エリア別の LINE 単価を別に計算し、画面と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | Y。シートは鍵なしで読めた。画面は Ads.tsx の verifyMark（data-verify-id / slot / value）で読める |
| AK5 | スプシ 1z5JU-Onf6wiqydFUeYYoQ0czXByyZbqH4JODWkYh6Ts タブ monet / lmessage（求人・エリア別） | 匿名 gviz（tqx=out:csv）。useAdsData は import しない。タブから別に集計する。今回のスポットチェックは monet タブ1回（200・5642行）。lmessage / adset_meta は同じシートIDで 12/2 12:50 に匿名読了（事実）。名前は出さない | 求人エリア別のリードを別集計し、画面と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | Y。シートは鍵なしで読めた。画面は Ads.tsx の verifyMark（data-verify-id / slot / value）で読める |
| AK6 | スプシ 1z5JU-Onf6wiqydFUeYYoQ0czXByyZbqH4JODWkYh6Ts タブ monet / lmessage（求人・エリア別） | 匿名 gviz（tqx=out:csv）。useAdsData は import しない。タブから別に集計する。今回のスポットチェックは monet タブ1回（200・5642行）。lmessage / adset_meta は同じシートIDで 12/2 12:50 に匿名読了（事実）。名前は出さない | 求人エリア別の CPL を別に計算し、画面と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | Y。シートは鍵なしで読めた。画面は Ads.tsx の verifyMark（data-verify-id / slot / value）で読める |
| AK7 | スプシ 1z5JU-Onf6wiqydFUeYYoQ0czXByyZbqH4JODWkYh6Ts タブ monet / lmessage（求人・エリア別） | 匿名 gviz（tqx=out:csv）。useAdsData は import しない。タブから別に集計する。今回のスポットチェックは monet タブ1回（200・5642行）。lmessage / adset_meta は同じシートIDで 12/2 12:50 に匿名読了（事実）。名前は出さない | 求人エリア別の CTR を別集計し、画面と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | Y。シートは鍵なしで読めた。画面は Ads.tsx の verifyMark（data-verify-id / slot / value）で読める |
| AK8 | スプシ 1z5JU-Onf6wiqydFUeYYoQ0czXByyZbqH4JODWkYh6Ts タブ monet / lmessage（求人・エリア別） | 匿名 gviz（tqx=out:csv）。useAdsData は import しない。タブから別に集計する。今回のスポットチェックは monet タブ1回（200・5642行）。lmessage / adset_meta は同じシートIDで 12/2 12:50 に匿名読了（事実）。名前は出さない | 求人エリア別の CPC を別集計し、画面と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | Y。シートは鍵なしで読めた。画面は Ads.tsx の verifyMark（data-verify-id / slot / value）で読める |
| AK9 | スプシ 1z5JU-Onf6wiqydFUeYYoQ0czXByyZbqH4JODWkYh6Ts タブ monet / lmessage（求人・エリア別） | 匿名 gviz（tqx=out:csv）。useAdsData は import しない。タブから別に集計する。今回のスポットチェックは monet タブ1回（200・5642行）。lmessage / adset_meta は同じシートIDで 12/2 12:50 に匿名読了（事実）。名前は出さない | 求人エリア別のフリークを別集計し、画面と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | Y。シートは鍵なしで読めた。画面は Ads.tsx の verifyMark（data-verify-id / slot / value）で読める |
| AF1 | スプシ 1z5JU-Onf6wiqydFUeYYoQ0czXByyZbqH4JODWkYh6Ts タブ monet（データ最新日） | 匿名 gviz（tqx=out:csv）。useAdsData は import しない。タブから別に集計する。今回のスポットチェックは monet タブ1回（200・5642行）。lmessage / adset_meta は同じシートIDで 12/2 12:50 に匿名読了（事実）。名前は出さない | 画面の「データ最新日」と monet の最新日が一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | Y。シートは鍵なしで読めた。画面は Ads.tsx の verifyMark（data-verify-id / slot / value）で読める |
| AF2 | スプシ 1z5JU-Onf6wiqydFUeYYoQ0czXByyZbqH4JODWkYh6Ts タブ monet・lmessage（LINE登録の急な落ち込み） | 匿名 gviz（tqx=out:csv）。useAdsData は import しない。タブから別に集計する。今回のスポットチェックは monet タブ1回（200・5642行）。lmessage / adset_meta は同じシートIDで 12/2 12:50 に匿名読了（事実）。名前は出さない | 落ち込み警告が出る院の件数（画面は件数のみ出している）を別実装で再計算して一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | Y。ソースは 1z5JU の monet / lmessage。画面は AutoTasks 上の隠し data-verify-id=AF2 で読める |
| AF3 | スプシ 1z5JU-Onf6wiqydFUeYYoQ0czXByyZbqH4JODWkYh6Ts タブ monet・lmessage（抜け日の注記・その他件数） | 匿名 gviz（tqx=out:csv）。useAdsData は import しない。タブから別に集計する。今回のスポットチェックは monet タブ1回（200・5642行）。lmessage / adset_meta は同じシートIDで 12/2 12:50 に匿名読了（事実）。名前は出さない | 抜けている日の件数（slot 01）と「その他（エリアなし）」件数（slot 02）を再計算して一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | Y。シートは鍵なしで読めた。画面は Ads.tsx の verifyMark（data-verify-id / slot / value）で読める |
| A7 | スプシ 1nR36MMsbtAT8f2ccYLBTZjZ4ESin9odmgWN2xP3oVSE タブ daily_new | 匿名 gviz。useSalonBoardData / useSalonBoardStylistData / useSalonBoardDailyNew / useStoreNewSales は import しない。今回のスポットチェックは store_official タブ1回（200・131行）。stylist_flat / daily_new / store_newsales は同じシートID。名前（スタイリスト列）はキーにだけ使い出力しない | 店舗別の新規数を別集計し、画面と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | Y。シートは鍵なしで読めた。画面は Ads.tsx の verifyMark（A7/A8/A9）で読める |
| A8 | スプシ 1nR36MMsbtAT8f2ccYLBTZjZ4ESin9odmgWN2xP3oVSE タブ daily_new ＋ 1z5JU の費用（計算：CPA） | 匿名 gviz。useSalonBoardData / useSalonBoardStylistData / useSalonBoardDailyNew / useStoreNewSales は import しない。今回のスポットチェックは store_official タブ1回（200・131行）。stylist_flat / daily_new / store_newsales は同じシートID。名前（スタイリスト列）はキーにだけ使い出力しない | 計算値。（広告費＋HPB費用）÷新規 を別に計算 vs 画面 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | Y。シートは鍵なしで読めた。画面は Ads.tsx の verifyMark（A7/A8/A9）で読める |
| A9 | スプシ 1nR36MMsbtAT8f2ccYLBTZjZ4ESin9odmgWN2xP3oVSE タブ store_newsales ＋ 費用（計算：ROAS） | 匿名 gviz。useSalonBoardData / useSalonBoardStylistData / useSalonBoardDailyNew / useStoreNewSales は import しない。今回のスポットチェックは store_official タブ1回（200・131行）。stylist_flat / daily_new / store_newsales は同じシートID。名前（スタイリスト列）はキーにだけ使い出力しない | 計算値。新規売上÷費用を別に計算 vs 画面 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | Y。シートは鍵なしで読めた。画面は Ads.tsx の verifyMark（A7/A8/A9）で読める |
| H2 | スプシ 1nR36MMsbtAT8f2ccYLBTZjZ4ESin9odmgWN2xP3oVSE タブ store_official | 匿名 gviz。useSalonBoardData / useSalonBoardStylistData / useSalonBoardDailyNew / useStoreNewSales は import しない。今回のスポットチェックは store_official タブ1回（200・131行）。stylist_flat / daily_new / store_newsales は同じシートID。名前（スタイリスト列）はキーにだけ使い出力しない | 全店総合売上を別集計し、画面と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | N。ソース（1nR36）は鍵なしで読める。画面 Home.tsx の店舗一覧・店舗カードに当該指標の data-verify が無い（店名の印だけ） |
| H3 | スプシ 1nR36MMsbtAT8f2ccYLBTZjZ4ESin9odmgWN2xP3oVSE タブ store_official | 匿名 gviz。useSalonBoardData / useSalonBoardStylistData / useSalonBoardDailyNew / useStoreNewSales は import しない。今回のスポットチェックは store_official タブ1回（200・131行）。stylist_flat / daily_new / store_newsales は同じシートID。名前（スタイリスト列）はキーにだけ使い出力しない | 全店総合技術売上を別集計し、画面と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | N。ソース（1nR36）は鍵なしで読める。画面 Home.tsx の店舗一覧・店舗カードに当該指標の data-verify が無い（店名の印だけ） |
| H4 | スプシ 1nR36MMsbtAT8f2ccYLBTZjZ4ESin9odmgWN2xP3oVSE タブ store_official | 匿名 gviz。useSalonBoardData / useSalonBoardStylistData / useSalonBoardDailyNew / useStoreNewSales は import しない。今回のスポットチェックは store_official タブ1回（200・131行）。stylist_flat / daily_new / store_newsales は同じシートID。名前（スタイリスト列）はキーにだけ使い出力しない | 全店総合店販売上を別集計し、画面と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | N。ソース（1nR36）は鍵なしで読める。画面 Home.tsx の店舗一覧・店舗カードに当該指標の data-verify が無い（店名の印だけ） |
| H5 | スプシ 1nR36MMsbtAT8f2ccYLBTZjZ4ESin9odmgWN2xP3oVSE タブ store_official | 匿名 gviz。useSalonBoardData / useSalonBoardStylistData / useSalonBoardDailyNew / useStoreNewSales は import しない。今回のスポットチェックは store_official タブ1回（200・131行）。stylist_flat / daily_new / store_newsales は同じシートID。名前（スタイリスト列）はキーにだけ使い出力しない | 全店売上単価を別に計算し、画面と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | N。ソース（1nR36）は鍵なしで読める。画面 Home.tsx の店舗一覧・店舗カードに当該指標の data-verify が無い（店名の印だけ） |
| HC1 | スプシ 1nR36MMsbtAT8f2ccYLBTZjZ4ESin9odmgWN2xP3oVSE タブ store_official | 匿名 gviz。useSalonBoardData / useSalonBoardStylistData / useSalonBoardDailyNew / useStoreNewSales は import しない。今回のスポットチェックは store_official タブ1回（200・131行）。stylist_flat / daily_new / store_newsales は同じシートID。名前（スタイリスト列）はキーにだけ使い出力しない | 店舗カードの総売上を別集計し、画面と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | N。ソース（1nR36）は鍵なしで読める。画面 Home.tsx の店舗一覧・店舗カードに当該指標の data-verify が無い（店名の印だけ） |
| HC2 | スプシ 1nR36MMsbtAT8f2ccYLBTZjZ4ESin9odmgWN2xP3oVSE タブ store_official | 匿名 gviz。useSalonBoardData / useSalonBoardStylistData / useSalonBoardDailyNew / useStoreNewSales は import しない。今回のスポットチェックは store_official タブ1回（200・131行）。stylist_flat / daily_new / store_newsales は同じシートID。名前（スタイリスト列）はキーにだけ使い出力しない | 店舗カードの総客数を別集計し、画面と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | N。ソース（1nR36）は鍵なしで読める。画面 Home.tsx の店舗一覧・店舗カードに当該指標の data-verify が無い（店名の印だけ） |
| HC3 | スプシ 1nR36MMsbtAT8f2ccYLBTZjZ4ESin9odmgWN2xP3oVSE タブ store_official | 匿名 gviz。useSalonBoardData / useSalonBoardStylistData / useSalonBoardDailyNew / useStoreNewSales は import しない。今回のスポットチェックは store_official タブ1回（200・131行）。stylist_flat / daily_new / store_newsales は同じシートID。名前（スタイリスト列）はキーにだけ使い出力しない | 店舗カードの客単価を別に計算し、画面と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | N。ソース（1nR36）は鍵なしで読める。画面 Home.tsx の店舗一覧・店舗カードに当該指標の data-verify が無い（店名の印だけ） |
| HC4 | スプシ 1nR36MMsbtAT8f2ccYLBTZjZ4ESin9odmgWN2xP3oVSE タブ store_official | 匿名 gviz。useSalonBoardData / useSalonBoardStylistData / useSalonBoardDailyNew / useStoreNewSales は import しない。今回のスポットチェックは store_official タブ1回（200・131行）。stylist_flat / daily_new / store_newsales は同じシートID。名前（スタイリスト列）はキーにだけ使い出力しない | 店舗カードの新規数を別集計し、画面と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | N。ソース（1nR36）は鍵なしで読める。画面 Home.tsx の店舗一覧・店舗カードに当該指標の data-verify が無い（店名の印だけ） |
| SD1 | スプシ 1nR36MMsbtAT8f2ccYLBTZjZ4ESin9odmgWN2xP3oVSE タブ store_official | 匿名 gviz。useSalonBoardData / useSalonBoardStylistData / useSalonBoardDailyNew / useStoreNewSales は import しない。今回のスポットチェックは store_official タブ1回（200・131行）。stylist_flat / daily_new / store_newsales は同じシートID。名前（スタイリスト列）はキーにだけ使い出力しない | 店舗詳細の総売上を別集計し、画面と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | N。ソースは鍵なしで読める。画面 StoreDetail.tsx に data-verify が無い |
| SD2 | スプシ 1nR36MMsbtAT8f2ccYLBTZjZ4ESin9odmgWN2xP3oVSE タブ store_official | 匿名 gviz。useSalonBoardData / useSalonBoardStylistData / useSalonBoardDailyNew / useStoreNewSales は import しない。今回のスポットチェックは store_official タブ1回（200・131行）。stylist_flat / daily_new / store_newsales は同じシートID。名前（スタイリスト列）はキーにだけ使い出力しない | 店舗詳細の総客数を別集計し、画面と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | N。ソースは鍵なしで読める。画面 StoreDetail.tsx に data-verify が無い |
| SD3 | スプシ 1nR36MMsbtAT8f2ccYLBTZjZ4ESin9odmgWN2xP3oVSE タブ store_official | 匿名 gviz。useSalonBoardData / useSalonBoardStylistData / useSalonBoardDailyNew / useStoreNewSales は import しない。今回のスポットチェックは store_official タブ1回（200・131行）。stylist_flat / daily_new / store_newsales は同じシートID。名前（スタイリスト列）はキーにだけ使い出力しない | 店舗詳細の客単価を別に計算し、画面と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | N。ソースは鍵なしで読める。画面 StoreDetail.tsx に data-verify が無い |
| SD13 | スプシ 1nR36MMsbtAT8f2ccYLBTZjZ4ESin9odmgWN2xP3oVSE タブ stylist_flat ほか | 匿名 gviz。useSalonBoardData / useSalonBoardStylistData / useSalonBoardDailyNew / useStoreNewSales は import しない。今回のスポットチェックは store_official タブ1回（200・131行）。stylist_flat / daily_new / store_newsales は同じシートID。名前（スタイリスト列）はキーにだけ使い出力しない | 店舗内の月間表彰（順位・対象）を別計算し、画面と一致。名前は出さない | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | N。ソースは鍵なしで読める。画面 StoreDetail.tsx に data-verify が無い |
| SL1 | スプシ 1nR36MMsbtAT8f2ccYLBTZjZ4ESin9odmgWN2xP3oVSE タブ stylist_flat | 匿名 gviz。useSalonBoardData / useSalonBoardStylistData / useSalonBoardDailyNew / useStoreNewSales は import しない。今回のスポットチェックは store_official タブ1回（200・131行）。stylist_flat / daily_new / store_newsales は同じシートID。名前（スタイリスト列）はキーにだけ使い出力しない | スタッフ一覧の総売上を別集計し、画面と完全一致。名前はキーのみ | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | N。ソースは鍵なしで読める。画面 StaffList.tsx の総売上・稼働・総合点に data-verify が無い（あるのは NPS／一部のファンくる） |
| SL3 | スプシ 1nR36MMsbtAT8f2ccYLBTZjZ4ESin9odmgWN2xP3oVSE タブ stylist_flat ＋ 月末報告書 1DXAa（雇用形態） | 匿名 gviz。useSalonBoardData / useSalonBoardStylistData / useSalonBoardDailyNew / useStoreNewSales は import しない。今回のスポットチェックは store_official タブ1回（200・131行）。stylist_flat / daily_new / store_newsales は同じシートID。名前（スタイリスト列）はキーにだけ使い出力しない | 稼働率を別に計算し、画面と完全一致。名前はキーのみ | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | N。ソースは鍵なしで読める。画面 StaffList.tsx の総売上・稼働・総合点に data-verify が無い（あるのは NPS／一部のファンくる） |
| SL7 | スプシ 1nR36MMsbtAT8f2ccYLBTZjZ4ESin9odmgWN2xP3oVSE タブ stylist_flat ＋ 1DXAa ＋ 1xSm2 ＋ 1bbQT（総合点の計算） | 匿名 gviz。useSalonBoardData / useSalonBoardStylistData / useSalonBoardDailyNew / useStoreNewSales は import しない。今回のスポットチェックは store_official タブ1回（200・131行）。stylist_flat / daily_new / store_newsales は同じシートID。名前（スタイリスト列）はキーにだけ使い出力しない | 総合点を別に計算し、画面と完全一致。名前はキーのみ | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ×（12/2 scorecard。総合点の元にファンくるを含む。1bbQT の最新日11/18で定時取得を確かめられない）。照合が通れば照合+1。取得は照合合格だけでは上がらない。4条件すべて◯も上がらない | N。ソースは鍵なしで読める。画面 StaffList.tsx の総売上・稼働・総合点に data-verify が無い（あるのは NPS／一部のファンくる） |
| SDt1 | スプシ 1nR36MMsbtAT8f2ccYLBTZjZ4ESin9odmgWN2xP3oVSE タブ stylist_flat | 匿名 gviz。useSalonBoardData / useSalonBoardStylistData / useSalonBoardDailyNew / useStoreNewSales は import しない。今回のスポットチェックは store_official タブ1回（200・131行）。stylist_flat / daily_new / store_newsales は同じシートID。名前（スタイリスト列）はキーにだけ使い出力しない | スタッフ詳細の総売上を別集計し、画面と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | N。ソースは鍵なしで読める。画面 StaffDetail.tsx に data-verify が無い |
| SDt2 | スプシ 1nR36MMsbtAT8f2ccYLBTZjZ4ESin9odmgWN2xP3oVSE タブ stylist_flat | 匿名 gviz。useSalonBoardData / useSalonBoardStylistData / useSalonBoardDailyNew / useStoreNewSales は import しない。今回のスポットチェックは store_official タブ1回（200・131行）。stylist_flat / daily_new / store_newsales は同じシートID。名前（スタイリスト列）はキーにだけ使い出力しない | スタッフ詳細の技術売上を別集計し、画面と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | N。ソースは鍵なしで読める。画面 StaffDetail.tsx に data-verify が無い |
| SDt3 | スプシ 1nR36MMsbtAT8f2ccYLBTZjZ4ESin9odmgWN2xP3oVSE タブ stylist_flat | 匿名 gviz。useSalonBoardData / useSalonBoardStylistData / useSalonBoardDailyNew / useStoreNewSales は import しない。今回のスポットチェックは store_official タブ1回（200・131行）。stylist_flat / daily_new / store_newsales は同じシートID。名前（スタイリスト列）はキーにだけ使い出力しない | スタッフ詳細の店販売上を別集計し、画面と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | N。ソースは鍵なしで読める。画面 StaffDetail.tsx に data-verify が無い |
| SDt4 | スプシ 1nR36MMsbtAT8f2ccYLBTZjZ4ESin9odmgWN2xP3oVSE タブ stylist_flat | 匿名 gviz。useSalonBoardData / useSalonBoardStylistData / useSalonBoardDailyNew / useStoreNewSales は import しない。今回のスポットチェックは store_official タブ1回（200・131行）。stylist_flat / daily_new / store_newsales は同じシートID。名前（スタイリスト列）はキーにだけ使い出力しない | スタッフ詳細の総客数を別集計し、画面と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | N。ソースは鍵なしで読める。画面 StaffDetail.tsx に data-verify が無い |
| SDt5 | スプシ 1nR36MMsbtAT8f2ccYLBTZjZ4ESin9odmgWN2xP3oVSE タブ stylist_flat | 匿名 gviz。useSalonBoardData / useSalonBoardStylistData / useSalonBoardDailyNew / useStoreNewSales は import しない。今回のスポットチェックは store_official タブ1回（200・131行）。stylist_flat / daily_new / store_newsales は同じシートID。名前（スタイリスト列）はキーにだけ使い出力しない | スタッフ詳細の客単価を別に計算し、画面と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | N。ソースは鍵なしで読める。画面 StaffDetail.tsx に data-verify が無い |
| SDt7 | スプシ 1nR36MMsbtAT8f2ccYLBTZjZ4ESin9odmgWN2xP3oVSE タブ stylist_flat ＋ 1DXAa | 匿名 gviz。useSalonBoardData / useSalonBoardStylistData / useSalonBoardDailyNew / useStoreNewSales は import しない。今回のスポットチェックは store_official タブ1回（200・131行）。stylist_flat / daily_new / store_newsales は同じシートID。名前（スタイリスト列）はキーにだけ使い出力しない | スタッフ詳細の稼働率を別に計算し、画面と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | N。ソースは鍵なしで読める。画面 StaffDetail.tsx に data-verify が無い |
| SDt13 | スプシ 1nR36MMsbtAT8f2ccYLBTZjZ4ESin9odmgWN2xP3oVSE タブ stylist_flat ＋ 1DXAa ほか（総合点） | 匿名 gviz。useSalonBoardData / useSalonBoardStylistData / useSalonBoardDailyNew / useStoreNewSales は import しない。今回のスポットチェックは store_official タブ1回（200・131行）。stylist_flat / daily_new / store_newsales は同じシートID。名前（スタイリスト列）はキーにだけ使い出力しない | スタッフ詳細の総合点を別に計算し、画面と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard の記載）。同じ総合点の SL7 はファンくる理由で×。SDt13 の再判定はしていない（未確認）。照合が通れば照合+1。4条件すべて◯は上がらない | N。ソースは鍵なしで読める。画面 StaffDetail.tsx に data-verify が無い |
| SDs3 | スプシ 1nR36MMsbtAT8f2ccYLBTZjZ4ESin9odmgWN2xP3oVSE タブ stylist_flat ＋ 1DXAa | 匿名 gviz。useSalonBoardData / useSalonBoardStylistData / useSalonBoardDailyNew / useStoreNewSales は import しない。今回のスポットチェックは store_official タブ1回（200・131行）。stylist_flat / daily_new / store_newsales は同じシートID。名前（スタイリスト列）はキーにだけ使い出力しない | スタッフ版・詳細の稼働率を別に計算し、画面と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | N。ソースは鍵なしで読める。画面 StaffDetail.tsx に data-verify が無い |
| SDs6 | スプシ 1nR36MMsbtAT8f2ccYLBTZjZ4ESin9odmgWN2xP3oVSE タブ stylist_flat | 匿名 gviz。useSalonBoardData / useSalonBoardStylistData / useSalonBoardDailyNew / useStoreNewSales は import しない。今回のスポットチェックは store_official タブ1回（200・131行）。stylist_flat / daily_new / store_newsales は同じシートID。名前（スタイリスト列）はキーにだけ使い出力しない | スタッフ版・詳細の個人売上（総売上・技術・店販・客数・客単価）を別集計し、画面と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | N。ソースは鍵なしで読める。画面 StaffDetail.tsx に data-verify が無い |
| E1 | スプシ 1nR36MMsbtAT8f2ccYLBTZjZ4ESin9odmgWN2xP3oVSE タブ stylist_flat ＋ 1DXAa（雇用形態） | 匿名 gviz。useSalonBoardData / useSalonBoardStylistData / useSalonBoardDailyNew / useStoreNewSales は import しない。今回のスポットチェックは store_official タブ1回（200・131行）。stylist_flat / daily_new / store_newsales は同じシートID。名前（スタイリスト列）はキーにだけ使い出力しない | 雇用形態別の1人あたり月間平均売上を別に計算し、画面と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | N。ソースは鍵なしで読める。画面 EmploymentRanking.tsx に指標の data-verify が無い（あるのは切替の testid だけ） |
| E2 | スプシ 1nR36MMsbtAT8f2ccYLBTZjZ4ESin9odmgWN2xP3oVSE タブ stylist_flat ＋ 1DXAa | 匿名 gviz。useSalonBoardData / useSalonBoardStylistData / useSalonBoardDailyNew / useStoreNewSales は import しない。今回のスポットチェックは store_official タブ1回（200・131行）。stylist_flat / daily_new / store_newsales は同じシートID。名前（スタイリスト列）はキーにだけ使い出力しない | 雇用形態別の期間合計を別に計算し、画面と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | N。ソースは鍵なしで読める。画面 EmploymentRanking.tsx に指標の data-verify が無い（あるのは切替の testid だけ） |
| E3 | スプシ 1nR36MMsbtAT8f2ccYLBTZjZ4ESin9odmgWN2xP3oVSE タブ stylist_flat ＋ 1DXAa | 匿名 gviz。useSalonBoardData / useSalonBoardStylistData / useSalonBoardDailyNew / useStoreNewSales は import しない。今回のスポットチェックは store_official タブ1回（200・131行）。stylist_flat / daily_new / store_newsales は同じシートID。名前（スタイリスト列）はキーにだけ使い出力しない | 雇用形態別の順位を別に計算し、画面と完全一致。名前は出さない | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | N。ソースは鍵なしで読める。画面 EmploymentRanking.tsx に指標の data-verify が無い（あるのは切替の testid だけ） |
| HC5 | スプシ 1DXAaFk0aLDZwXq28krOcrDSiTOwd6BeTzV-xFXbLuKI gid 505478524（月末報告書） | 匿名 export?format=csv&gid=505478524。useMonthlyReport は import しない。今回のスポットチェックで 200・279行。名前はキーにだけ使い出力しない | 店舗カードの次回予約率を別集計し、画面と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | N。ソース（1DXAa）は鍵なしで読める。画面 Home.tsx の店舗カード「次回予約率」に data-verify が無い |
| SD4 | スプシ 1DXAaFk0aLDZwXq28krOcrDSiTOwd6BeTzV-xFXbLuKI gid 505478524 | 匿名 export?format=csv&gid=505478524。useMonthlyReport は import しない。今回のスポットチェックで 200・279行。名前はキーにだけ使い出力しない | 店舗詳細の次回予約率を別集計し、画面と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | N。ソースは鍵なしで読める。画面 StoreDetail.tsx に data-verify が無い |
| SL2 | スプシ 1DXAaFk0aLDZwXq28krOcrDSiTOwd6BeTzV-xFXbLuKI gid 505478524 | 匿名 export?format=csv&gid=505478524。useMonthlyReport は import しない。今回のスポットチェックで 200・279行。名前はキーにだけ使い出力しない | スタッフ一覧の次回予約を別集計し、画面と完全一致。名前はキーのみ | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | N。ソースは鍵なしで読める。画面 StaffList.tsx の次回予約・提出状況に data-verify が無い |
| SL8 | スプシ 1DXAaFk0aLDZwXq28krOcrDSiTOwd6BeTzV-xFXbLuKI gid 505478524 | 匿名 export?format=csv&gid=505478524。useMonthlyReport は import しない。今回のスポットチェックで 200・279行。名前はキーにだけ使い出力しない | 月末報告書の提出状況を別判定し、画面と完全一致。名前はキーのみ | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | N。ソースは鍵なしで読める。画面 StaffList.tsx の次回予約・提出状況に data-verify が無い |
| SDt6 | スプシ 1DXAaFk0aLDZwXq28krOcrDSiTOwd6BeTzV-xFXbLuKI gid 505478524 | 匿名 export?format=csv&gid=505478524。useMonthlyReport は import しない。今回のスポットチェックで 200・279行。名前はキーにだけ使い出力しない | スタッフ詳細の次回予約率を別集計し、画面と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | N。ソースは鍵なしで読める。画面 StaffDetail.tsx に data-verify が無い |
| SDt14 | スプシ 1DXAaFk0aLDZwXq28krOcrDSiTOwd6BeTzV-xFXbLuKI gid 505478524 | 匿名 export?format=csv&gid=505478524。useMonthlyReport は import しない。今回のスポットチェックで 200・279行。名前はキーにだけ使い出力しない | スタッフ詳細の目標との差を別計算し、画面と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | N。ソースは鍵なしで読める。画面 StaffDetail.tsx に data-verify が無い |
| SDs2 | スプシ 1DXAaFk0aLDZwXq28krOcrDSiTOwd6BeTzV-xFXbLuKI gid 505478524 | 匿名 export?format=csv&gid=505478524。useMonthlyReport は import しない。今回のスポットチェックで 200・279行。名前はキーにだけ使い出力しない | スタッフ版・詳細の次回予約を別集計し、画面と完全一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ◯（12/2 scorecard）。照合が通れば照合+1（広い定義を満たす場合）。取得は据え置き。4条件すべて◯は検知・継続が0のため上がらない | N。ソースは鍵なしで読める。画面 StaffDetail.tsx に data-verify が無い |
| SD9 | スプシ 1bbQT7eBb2Om1ODgsL_g0dx_bcw55j3RHRRJGr7xSwsg（ファンくる・デフォルトタブ） | 匿名 gviz（シート指定なし＝アプリと同じ）。useFankuruData は import しない。今回のスポットチェックで 200・95行。担当者名はキーにだけ使い出力しない | 店舗詳細のファンくる「仕上がり」を別集計し、画面と一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ×（12/2 scorecard。1bbQT の最新日11/18。定時取得の成功を確かめられない（入り方がPDF由来の手入力の可能性））。照合が通れば照合+1。取得は照合合格だけでは上がらない。4条件すべて◯も上がらない | N。ソース（1bbQT）は鍵なしで読める。画面 StoreDetail.tsx に data-verify が無い |
| SD10 | スプシ 1bbQT7eBb2Om1ODgsL_g0dx_bcw55j3RHRRJGr7xSwsg | 匿名 gviz（シート指定なし＝アプリと同じ）。useFankuruData は import しない。今回のスポットチェックで 200・95行。担当者名はキーにだけ使い出力しない | 店舗詳細のファンくる「スタッフ」を別集計し、画面と一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ×（12/2 scorecard。1bbQT の最新日11/18。定時取得の成功を確かめられない（入り方がPDF由来の手入力の可能性））。照合が通れば照合+1。取得は照合合格だけでは上がらない。4条件すべて◯も上がらない | N。ソース（1bbQT）は鍵なしで読める。画面 StoreDetail.tsx に data-verify が無い |
| SD11 | スプシ 1bbQT7eBb2Om1ODgsL_g0dx_bcw55j3RHRRJGr7xSwsg | 匿名 gviz（シート指定なし＝アプリと同じ）。useFankuruData は import しない。今回のスポットチェックで 200・95行。担当者名はキーにだけ使い出力しない | 店舗詳細のファンくる「空間」を別集計し、画面と一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ×（12/2 scorecard。1bbQT の最新日11/18。定時取得の成功を確かめられない（入り方がPDF由来の手入力の可能性））。照合が通れば照合+1。取得は照合合格だけでは上がらない。4条件すべて◯も上がらない | N。ソース（1bbQT）は鍵なしで読める。画面 StoreDetail.tsx に data-verify が無い |
| SD12 | スプシ 1bbQT7eBb2Om1ODgsL_g0dx_bcw55j3RHRRJGr7xSwsg | 匿名 gviz（シート指定なし＝アプリと同じ）。useFankuruData は import しない。今回のスポットチェックで 200・95行。担当者名はキーにだけ使い出力しない | 店舗詳細のファンくる「金額」を別集計し、画面と一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ×（12/2 scorecard。1bbQT の最新日11/18。定時取得の成功を確かめられない（入り方がPDF由来の手入力の可能性））。照合が通れば照合+1。取得は照合合格だけでは上がらない。4条件すべて◯も上がらない | N。ソース（1bbQT）は鍵なしで読める。画面 StoreDetail.tsx に data-verify が無い |
| SL6 | スプシ 1bbQT7eBb2Om1ODgsL_g0dx_bcw55j3RHRRJGr7xSwsg | 匿名 gviz（シート指定なし＝アプリと同じ）。useFankuruData は import しない。今回のスポットチェックで 200・95行。担当者名はキーにだけ使い出力しない | スタッフ一覧のファンくるを別集計し、画面と一致。名前はキーのみ | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ×（12/2 scorecard。1bbQT の最新日11/18。定時取得の成功を確かめられない（入り方がPDF由来の手入力の可能性））。照合が通れば照合+1。取得は照合合格だけでは上がらない。4条件すべて◯も上がらない | N。ソースは鍵なしで読める。StaffList の data-verify-fankuru は surveyonly 行にだけあり、本一覧の行には無い |
| SLs3 | スプシ 1bbQT7eBb2Om1ODgsL_g0dx_bcw55j3RHRRJGr7xSwsg | 匿名 gviz（シート指定なし＝アプリと同じ）。useFankuruData は import しない。今回のスポットチェックで 200・95行。担当者名はキーにだけ使い出力しない | スタッフ版・一覧のファンくるを別集計し、画面と一致。名前はキーのみ | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ×（12/2 scorecard。1bbQT の最新日11/18。定時取得の成功を確かめられない（入り方がPDF由来の手入力の可能性））。照合が通れば照合+1。取得は照合合格だけでは上がらない。4条件すべて◯も上がらない | N。ソースは鍵なしで読める。StaffList の data-verify-fankuru は surveyonly 行にだけあり、本一覧の行には無い |
| SDt11 | スプシ 1bbQT7eBb2Om1ODgsL_g0dx_bcw55j3RHRRJGr7xSwsg | 匿名 gviz（シート指定なし＝アプリと同じ）。useFankuruData は import しない。今回のスポットチェックで 200・95行。担当者名はキーにだけ使い出力しない | スタッフ詳細のファンくる4分類を別集計し、画面と一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ×（12/2 scorecard。1bbQT の最新日11/18。定時取得の成功を確かめられない（入り方がPDF由来の手入力の可能性））。照合が通れば照合+1。取得は照合合格だけでは上がらない。4条件すべて◯も上がらない | N。ソースは鍵なしで読める。画面 StaffDetail.tsx に data-verify が無い |
| SDs4 | スプシ 1bbQT7eBb2Om1ODgsL_g0dx_bcw55j3RHRRJGr7xSwsg | 匿名 gviz（シート指定なし＝アプリと同じ）。useFankuruData は import しない。今回のスポットチェックで 200・95行。担当者名はキーにだけ使い出力しない | スタッフ版・詳細の顧客満足度（ファンくる側）を別集計し、画面と一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ×（12/2 scorecard。1bbQT の最新日11/18。定時取得の成功を確かめられない（入り方がPDF由来の手入力の可能性））。照合が通れば照合+1。取得は照合合格だけでは上がらない。4条件すべて◯も上がらない | N。ソースは鍵なしで読める。画面 StaffDetail.tsx に data-verify が無い |
| SVD4 | スプシ 1bbQT7eBb2Om1ODgsL_g0dx_bcw55j3RHRRJGr7xSwsg | 匿名 gviz（シート指定なし＝アプリと同じ）。useFankuruData は import しない。今回のスポットチェックで 200・95行。担当者名はキーにだけ使い出力しない | アンケート店詳細のファンくる4分類を別集計し、画面と一致 | 名前を含まないfixture CSVで不一致テスト ＋ 本番シートの匿名 gviz/csv との dry-run（件数・数値だけ比較。名前はログに出さない） | ×（12/2 scorecard。1bbQT の最新日11/18。定時取得の成功を確かめられない（入り方がPDF由来の手入力の可能性））。照合が通れば照合+1。取得は照合合格だけでは上がらない。4条件すべて◯も上がらない | N。ソースは鍵なしで読める。画面 SurveyDetail.tsx に data-verify が無い |

### 7.3 N の 44 項目と理由（再掲）

| 項目ID | 理由 |
|---|---|
| R12 | そろい具合％の data-verify が無い（ideal・remaining はある。％は MeterButton に出ているが照合ジョブは今読めない） |
| H2・H3・H4・H5・HC1・HC2・HC3・HC4 | 管理者 Home（店舗一覧・店舗カード）に当該指標の data-verify が無い（店名の印だけ） |
| A7・A8・A9 以外の P6 のうち SD1・SD2・SD3・SD13 | StoreDetail.tsx に data-verify が無い |
| SL1・SL3・SL7 | StaffList.tsx に総売上・稼働・総合点の data-verify が無い |
| SDt1・SDt2・SDt3・SDt4・SDt5・SDt7・SDt13・SDs3・SDs6 | StaffDetail.tsx に data-verify が無い |
| E1・E2・E3 | EmploymentRanking.tsx に指標の data-verify が無い |
| HC5 | Home の店舗カード「次回予約率」に data-verify が無い |
| SD4 | StoreDetail.tsx に data-verify が無い |
| SL2・SL8 | StaffList.tsx に次回予約・提出状況の data-verify が無い |
| SDt6・SDt14・SDs2 | StaffDetail.tsx に data-verify が無い |
| SD9・SD10・SD11・SD12 | StoreDetail.tsx に data-verify が無い |
| SL6・SLs3 | StaffList の data-verify-fankuru は surveyonly 行にだけあり、本一覧の行には無い |
| SDt11・SDs4 | StaffDetail.tsx に data-verify が無い |
| SVD4 | SurveyDetail.tsx に data-verify が無い |

## 8. 残り54項目の着手日（推定）

前提（推定）：12/3 から毎日（土日を含む）進める。80項目を先に作り、日数は §4 を 21件・7件に合わせて少し短くした（広告 3.5日、月末報告書 1日）。8:17〜8:30 のマージは避ける。定義・鍵が来ない項目は、その日まで着手できない。

80項目の作業目安（推定）：

| 期間（推定） | 対象 |
|---|---|
| 12/3〜12/4 | G1〜G5・T1〜T4 の独立化、T5、R12〜R14（R12 は％の目印を先に足す） |
| 12/4〜12/8 | 広告21 |
| 12/8〜12/13 | サロンボード30（N の項目は目印の追加を含む） |
| 12/13〜12/14 | 月末報告書7 |
| 12/14〜12/16 | ファンくる9 |
| 12/16 ごろ | 80項目の照合コードが出そろう目安 |

残り54の着手（推定）：

| 塊 | 項目数 | 項目ID | 着手日（推定） | 作業日数（推定） | 条件 |
|---|---|---|---|---|---|
| NPS | 26 | NPS-L1・L2・S1、P3（H6、SD5〜8、SN1〜3、SDt8〜10、SDt12、SDs1、SDs5、SVD1〜3）、P2（SL4・SL5・SLs1・SLs2・SV1・SVs1） | **12/3 に参照先の切り替え（ID・タブ・列・公開）が先。** 26項目の照合づくりは切替のあと（以前の 12/16 は旧スキーマ前提。詳細は §9） | 切替 0.5〜1日＋履歴方針次第。そのあと不一致の数え直し＋4日（推定） | 新シートは匿名 gviz が 401。列と店名の形が違う。過去 2610 件は新シートに無い。47対41は旧シート上の話。P2 の分母の扱いは判断待ち |
| 定義待ち | 10 | AC1、AG1、N1、N2、N3、N4、N5、N6、N7、K1 | **定義が決まった日**と、エンジニアの空き（目安 12/16 以降）のうち遅い方 | 2.5 | 展開数・種類の定義が先。AC1・AG1 の画面目印は既にある |
| カウンセリング（入り方未確認） | 4 | CO1、CO2、COs1、COs2 | **入り方が確認できた日**と、空き（目安 12/21 ごろ）のうち遅い方 | 1 | 確認が先。Counseling.tsx に data-verify が無い |
| 佑馬さんの判断・鍵が要る | 14 | D1〜D12、A3、R18 | **判断・鍵が揃った日**と、空き（目安 12/16 以降）のうち遅い方。D6・D8 の「取れるか」調査は 12/3 の週に並行してよい | 13（店舗診断12＋R18 1） | Meta / Clarity の鍵、A3 の扱い、D6・D8 が取れないとき、R18 の GAS doGet 承認 |

定義・鍵が 12/16 より前に揃っても、担当が1人なら80項目の作業中は後ろにずれる（推定）。逆に判断が遅れると、その塊の開始はその日になる。


## 9. NPS元シートの切り替え（2026-12-02 22:15 JST、読み取りのみ）

佑馬さん 12/2 22:03：「明日からスプレッドシートがこれに変わる」。新ブックは `1ApNxMJSIAPRAKGhzIqoZiq2y435CD9mMuaupSbBHp4g`（題名「monet口コミアンケート 回答（本番）」）。コード変更・PR・両シートへの書き込みはしていない。氏名・お客様名と回答本文は出していない（件数と列名と店舗名だけ）。

確かめた方法：Google Drive コネクタでタブ一覧と、個人情報にならない列だけを読んだ。新シートの「担当」「追加」「削除」「理由」「AI文章」などは読んでいない。いま画面が読んでいる旧シート（`1xSm2poTIeRPFviVmINdWNWmLT5d9pXXL2XzWEQsxiRU` タブ「全店舗」）も、ヘッダと No.・口コミ作成日・サロン名・メニュー・NPS点数だけを同じコネクタで読んだ（スタッフ選択とコメント列は読んでいない）。GAS のトリガー・プロパティ・デプロイは開いていない。

### 9.1 新ブックのタブ（グリッドサイズは空き行を含む。実データ行は別）

作成 2026-11-24 23:16 JST。Drive 上の更新は 2026-12-02 22:02 JST（閲覧時刻と同じ可能性あり）。サイズ 4,270 バイト。

| タブ | グリッド | ヘッダ（1行目） | 実データ行（ヘッダ除く） | 内容の要約（値は出さない） |
|---|---|---|---|---|
| シート1 | 1000×26 | 空 | 0（A1:Z10 も空） | 未使用 |
| 回答 | 1007×26 | 日時, ID, 院コード, 院, 言語, メニュー, 担当, おすすめ度, 価格, 空間, スタッフ, 仕上がり, 理由 | **7** | 空ではない。11/24〜11/25 の初期データ。過去分の一括移行では無い |
| AI文章 | 1016×26 | 日時, 回答ID, 院コード, おすすめ度, 終了理由, 入力トークン, 出力トークン, AI文章 | **16**（日時・回答ID・院コードだけ数えた。文章列は読んでいない） | 回答7件より多い。回答IDに STYLETEST / AUDITTEST / FIXTEST と、空の行がある |
| スタッフ | 1000×26 | 院コード, 院, スタッフ（HPBより）, 更新日時 | **10**（院コードと院だけ。スタッフ列は読んでいない） | 店舗マスタ相当。10院 |
| スタッフ変更 | 1001×26 | 日時, 院コード, 院, 追加, 削除 | **1**（日時・院コード・院だけ。追加・削除は読んでいない） | 日時 2026-12-02 09:42:10、院は岡本院 |

### 9.2 いま画面が読んでいる旧シートとの比較

旧ブック題名「monet：NPSレポートデータ」。タブは「全店舗」のほか院別タブ（堀江院、堀江院2nd、福島院、高槻院、姪浜院、楽々園院、土橋院）と「口コミ数集計」。画面と照合が使っているのは **全店舗だけ**（`useNpsData.ts` の `SHEET_NAME`、`scripts/verify/nps.ts` の gviz URL）。作成 2026-02-17。Drive の更新日時は **2026-11-23 16:20 JST**。サイズ 345,288 バイト。全店舗はヘッダ1＋データ **2610** 行。

| | 旧（全店舗。いまの参照先） | 新（回答。12/3 からの先） |
|---|---|---|
| 列（11対13） | No., 口コミ作成日, サロン名, メニュー, スタッフ選択, NPS点数, 金額について, 空間について, スタッフについて, 仕上がりについて, レビュー文 | 日時, ID, 院コード, 院, 言語, メニュー, 担当, おすすめ度, 価格, 空間, スタッフ, 仕上がり, 理由 |
| いまのコードの読み方 | ヘッダ名ではなく位置（0=No., 1=日付, 2=店, 3=メニュー, 4=スタッフ, 5=点数, 6〜10=コメント） | この並びにすると、日付が ID、店が院コード、スタッフが言語、点数がメニューになり、壊れる |
| 日付の列名と形式 | 口コミ作成日。**YYYY/MM/DD**（ゼロ埋め、時刻なし）。2610件すべてこの形 | 日時。**YYYY-MM-DD HH:MM:SS**（ハイフン、秒まで） |
| 日付の範囲 | 2026/01/29 〜 2026/11/30（1月13件〜11月320件） | 2026-11-24 23:18:45 〜 2026-11-25 12:01:08（7件だけ） |
| 回答件数 | **2610**（うちメニュー空が15。点数はすべて 0〜10 の整数） | **7**（おすすめ度は 7〜9 の整数7件） |
| 店舗の表記 | フル名 10 種。例: 「monet 岡山下伊福院」「monet 岡本」「monet 春日院」「monet 白髪染めと髪質改善のサロン 堀江院 2nd」「monet[モネ] 白髪染めと髪質改善のサロン 土橋院」 | 院コード＋短い院名。回答に出ているのは horie2nd「堀江院 2nd」（5件）、kasuga「春日院」（1件）、horie「堀江院」（1件）。スタッフタブの10院は旧の短縮名と同じ顔ぶれ（春日院を含む）。ただしスタッフタブは「堀江院2nd」（スペース無し）、回答は「堀江院 2nd」（スペース有り） |
| 新規の列 | なし | 院コード、言語（回答7件はすべて ja）、ID |
| スタッフ列の名前 | スタッフ選択（「選択しない」や数字だけの誤入力を空にする処理あり） | 担当（値は見ていない） |
| 匿名 gviz（画面と同じ読み方） | 読める（公開のリンク閲覧。以前の確認と今回の旧シート Drive 読み） | **HTTP 401**（2026-12-02 22:10 ごろ JST にタブ「回答」へ鍵なし GET）。Drive コネクタ（佑馬さんの権限）では読めた |

旧シートの 11/24〜11/30 の口コミ作成日は **69 件**ある。新シートの7件の日時は 11/24〜11/25。同じ回答かどうかは、氏名を見ていないので未確認。Drive 上の旧シート更新が 11/23 なのに口コミ作成日が 11/30 まで入っている件は、日付列と更新日時の意味が違う可能性（推定）。

**空ではないが、過去 2610 件の移し替えでは無い。** 12/3 から新シートだけを読むと、画面の NPS は7件（または今後の新分だけ）になり、1月〜11/30 の蓄積は消える（推定：移さない場合）。

### 9.3 47行対41行の不一致と、26項目の計画への影響

事実：47対41は、旧シート（回答 1,690 件＋除外 920 件＝2,610 件）と名簿・月末報告書を、別コードで数え直して画面のスタッフ一覧と比べた結果（2026-12-02 12:57 JST の数え直し表（本ディレクトリの items.csv））。新シートの7件とは母数が違う。

- 参照先を新シートに変えても、**旧データの 47対41 が自動では直らない**。旧シートを見続ける限り、不一致も残る。
- 新シートだけに切り替えると、NPS の行がほとんど無くなるので、画面のスタッフ一覧の行数（名簿・月末報告書由来を含む）と NPS 件数の関係は別の形になる。**切替のあとで数え直す必要がある**（推定：件数は減るが、名寄せのロジックそのものは残る）。
- 26項目（NPS-L1/L2/S1 と P3・P2）の照合は、旧「全店舗」の位置読みを前提にできない。**12/3 の参照先変更（ID・タブ名・列の対応・匿名で読める公開）が先。** 以前の着手目安 12/16 は、この切替のあとにずらす。切替作業は 推定 0.5〜1 日（公開設定と列対応。過去分を移す・両方読むならそれ以上）。
- 本番の画面と照合ジョブは匿名 gviz なので、公開しないまま ID だけ変えると NPS が読めなくなる（下記）。Drive コネクタで開発中に読めても、Pages の画面は同じようには読めない。

佑馬さんの判断が要るもの（提案。まだ変えていない）:
1. 過去 2610 件を新シートへ移すか、当面は新旧を両方読むか、新シートだけにして画面の過去 NPS を手放すか。
2. 新シートを、旧シートと同じく「リンクを知っている全員が閲覧可」にするか（トークンはチャットに出さない。設定は佑馬さん）。しないなら、画面の取得方法をサーバ経由に変える必要があり、作業が増える（推定）。
3. 照合・画面は列名で読むようにするか（位置のままは使えない）。

### 9.4 コードの変更が要る場所と、12/3 に何も変えない場合

リポ origin/main（fd80f9e）を読んだ。GAS のトリガー・プロパティ・デプロイは開いていない。保存してある GAS のソースを ID で検索し、この ID は見つからなかった（未確認：本番 GAS）。

| 場所 | 何を変えるか | 変えないと 12/3 にどうなるか |
|---|---|---|
| `client/src/hooks/useNpsData.ts`（画面の唯一の取得点。Home / StaffList / StoreDetail / StaffDetail / SurveyList / SurveyDetail / NpsOverview / DataHealthPanel / AdminSurveys がこれを呼ぶ） | シート ID、タブ名「全店舗」→「回答」、列の対応（日時・院・担当・おすすめ度。院コード・言語は新規）。店名の畳み（短名「堀江院 2nd」は既存の parseStoreName で「堀江院2nd」になる。フル名前提の話は減る） | **何も変えない場合：** 画面は旧シートを読み続け、12/3 以降の新回答は出ない（推定：新回答が新シートだけに入るなら）。**ID とタブだけ変えて列と公開を変えない場合：** 匿名 gviz が 401 で取得失敗し、NPS の数字が空またはエラーになる。タブ「全店舗」は新ブックに無い。仮に「回答」を読めても、位置読みだと日付＝ID、店＝院コード、スタッフ＝言語、点数＝メニューになり、月も点数も壊れる |
| `scripts/verify/nps.ts`（NPS-L1/L2/S1。verify.yml の毎朝照合） | 同じ URL・タブ・`npsAnswersFromCsv` の位置読み（cols[1] 日付、[2] 店、[4] スタッフ、[5] 点数）。「選択しない」の扱いは「担当」の実値を見てから（今回は見ていない） | 何も変えない場合：照合も旧シートのまま。47対41は残る。ID だけ変えると nodata または誤った集計 |
| `server/routers/scheduledMonthlySync.ts` | ID と「全店舗」タブ。毎月6日の店舗名マッピング点検。gviz 前提 | 本番の GitHub Pages はこのサーバを使わない（静的配信）。この API がどこかで動いているかは未確認。動いていても、切替後は旧シートの店名だけを見ることになる |
| `client/src/pages/admin/AdminSurveys.tsx` 800 行付近 | 旧シートへの href | 設定タブ `/admin/*` は本番で開けない（台帳の対象外）。見た目のリンクが古いまま |
| `CLAUDE.md` | 記載の ID と「全店舗」 | 文書が古くなるだけ |
| テスト | `server/verifyNps.test.ts` は旧ヘッダと「monet … 堀江院 2nd」形式の fixture。`npsStaffChoice.test.ts` は数字だけ入力の扱いで、列名が変わっても関数は残る。`newStoreNameFolding.test.ts` は旧フル名の例 | 本番の数字は直接壊れない。切替の PR では fixture を新スキーマに合わせる必要あり |
| 新シートの共有 | 匿名 gviz が 401。旧シートはリンク閲覧可だった | ID を変えても、公開しなければブラウザの画面は読めない |
| 新タブ「スタッフ」「スタッフ変更」「AI文章」 | 今のダッシュボードは使っていない | 使わなくても画面は動く。使うかは別判断 |

GitHub Actions に NPS シートを写すワークフローは無い（画面がその場で gviz を読む）。sync-tasks / sync-staff の変更だけでは追従しない。

12/3 に何も変えない場合のまとめ（事実＋推定を分ける）：画面と照合は **旧シート 2610 件のまま動き続ける**（事実：コードが旧 ID を見ている）。新しい回答が新シートにだけ入るなら、**12/3 以降の NPS は画面に増えない**（推定）。いま新シートにある7件も画面には出ていない（事実：参照先が違う）。NPS を使っている画面項目（H6、店舗・スタッフ・アンケートの NPS 系、K1 の鮮度、照合の NPS-L1/L2/S1）は、参照先を変えるまで旧データのまま。
