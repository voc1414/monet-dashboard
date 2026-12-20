/**
 * スタッフマスタ — Notion「全スタッフ一覧」DB の写し（自動生成ファイル・手で編集しない）
 *
 * 正本: https://app.notion.com/p/2dfab44d3cb98031a890e8de4ed0d1ff
 *       （data source: collection://2dfab44d-3cb9-8077-8b43-000bfbfa4de8）
 * 生成: npm run sync:staff  （scripts/sync-staff-master.mjs）
 * 対象: Notion 側で「ダッシュボード対象」にチェックのある行＝進捗が 入社済 / 退職 の人。
 *
 * 退社・在籍を直すときは **Notion を編集** してから再生成すること。
 * ここを手で書き換えても次の同期で上書きされる。
 *
 * 注意: displayName（サロンボード表示名）はローマ字が多く、Akiko / Mika / Yu / Nao /
 * Mayu / Minaho / Yukiko が複数店舗に重複する。照合は必ず store とセットで行う。
 *
 * 呼び名（ニックネーム）はここに持たない。正本は月末報告書スプレッドシートのニックネーム列
 * （2026-10-02 林さん決定。lib/staffDisplayName.ts 参照）。
 *
 * kana（"せい めい"）は表記ゆれ照合の材料。カタカナ・ローマ字のゆれは lib/stylistAlias.ts が
 * ここから機械生成する。別名を手で並べた表は増やさない（読みを直すなら Notion の「かな」）。
 */

export type StaffMasterEntry = {
  /** Notion の氏名（人事上の正式名） */
  name: string;
  /** 所属店舗（正規化後の呼称。例: 堀江院2nd） */
  store: string;
  /** サロンボード・月末報告書に出る表示名 */
  displayName: string;
  /**
   * 氏名の読み。"せい めい"（ひらがな・半角スペース区切り）。Notion「かな」列が正本。
   * 表記ゆれ照合の材料で、未入力なら空文字（照合はできるが かな・ローマ字では当たらない）
   */
  kana: string;
  status: "active" | "retired";
  /** "YYYY-MM"。この月以降のデータを除外する。在籍者は null */
  retiredMonth: string | null;
  /** 店舗を移った人だけ。Notion「店舗の履歴」（例「土橋院 〜2026-11 / 本通り院 2026-12〜」） */
  storeHistory?: string;
  /**
   * Notion「LINE ID」（monet本部LINEの本人のLINEユーザーID）の照合キー。公開リポジトリなのでIDそのものは書かず、
   * SHA-256 の先頭16文字だけを持つ（lib/lineIdKey.ts）。月末報告書の名前が月ごとに違っても同じ人にするために使う。
   */
  lineIdKeys?: string[];
};

export const STAFF_STATUS_REVIEW_COUNT = 0;

export const STAFF_MASTER: StaffMasterEntry[] = [
  { name: "小笠原理歩", store: "岡本院", displayName: "Riho", kana: "おがさわら りほ", status: "active", retiredMonth: null, lineIdKeys: ["b481dbf70a20070e"] },
  { name: "松田さつき", store: "岡本院", displayName: "Satsuki", kana: "まつだ さつき", status: "active", retiredMonth: null, lineIdKeys: ["d2a54197e88d3ee4"] },
  { name: "中村夏菜子", store: "岡本院", displayName: "Kanako", kana: "なかむら かなこ", status: "active", retiredMonth: null, lineIdKeys: ["99bc03dcaa7b00dd"] },
  { name: "福長久美子", store: "岡本院", displayName: "みい子", kana: "ふくなが くみこ", status: "active", retiredMonth: null, lineIdKeys: ["9c52713f8a4cf193"] },
  { name: "岡野彩純", store: "下伊福院", displayName: "岡野 彩純", kana: "おかの あすみ", status: "active", retiredMonth: null, lineIdKeys: ["b847ed297e7eff2b"] },
  { name: "坂本あさみ", store: "下伊福院", displayName: "坂本 亜佐美", kana: "さかもと あさみ", status: "active", retiredMonth: null, lineIdKeys: ["993809f76ef9c650"] },
  { name: "草加ゆかり", store: "下伊福院", displayName: "草加ゆかり", kana: "", status: "active", retiredMonth: null, lineIdKeys: ["eb0b82259a501da5"] },
  { name: "田窪莉央", store: "下伊福院", displayName: "田窪 莉央", kana: "たくぼ りお", status: "active", retiredMonth: null, lineIdKeys: ["df1ca76ea00c304f"] },
  { name: "井上恵子", store: "楽々園院", displayName: "井上 恵子", kana: "いのうえ けいこ", status: "active", retiredMonth: null, lineIdKeys: ["61dc30676e6b3b51"] },
  { name: "山岡ようこ", store: "楽々園院", displayName: "石原 ようこ", kana: "いしはら ようこ", status: "active", retiredMonth: null, lineIdKeys: ["ed1b688c51e47dfd"] },
  { name: "千葉祐子", store: "楽々園院", displayName: "千葉 祐子", kana: "ちば ゆうこ", status: "active", retiredMonth: null, lineIdKeys: ["7628c61c1e53373a"] },
  { name: "前田慶子", store: "楽々園院", displayName: "前田 慶子", kana: "まえだ けいこ", status: "active", retiredMonth: null, lineIdKeys: ["1106869ade2b1931"] },
  { name: "田中江梨子", store: "楽々園院", displayName: "田中 江梨子", kana: "たなか えりこ", status: "active", retiredMonth: null, lineIdKeys: ["a798b4732c14ad40"] },
  { name: "橋本 尚江", store: "高槻院", displayName: "Nao", kana: "はしもと なおえ", status: "active", retiredMonth: null, lineIdKeys: ["876a218c82414f28"] },
  { name: "原田 明日香", store: "高槻院", displayName: "Asuka", kana: "はらだ あすか", status: "active", retiredMonth: null, lineIdKeys: ["00b348925beb8586"] },
  { name: "田中 莉子", store: "高槻院", displayName: "Mariko", kana: "たなか まりこ", status: "active", retiredMonth: null, lineIdKeys: ["86efce5f039344b8"] },
  { name: "藤谷 裕子", store: "高槻院", displayName: "Yuko", kana: "ふじたに ゆうこ", status: "active", retiredMonth: null, lineIdKeys: ["792cbc42cc152a07"] },
  { name: "北相模ひろみ", store: "高槻院", displayName: "hiromi", kana: "きたさがみ ひろみ", status: "active", retiredMonth: null, lineIdKeys: ["e197d80aac62015c"] },
  { name: "岡沙紀", store: "春日院", displayName: "Oka", kana: "おか さき", status: "active", retiredMonth: null, lineIdKeys: ["968509acca3e330c"] },
  { name: "甲斐久仁子", store: "春日院", displayName: "Kai", kana: "かい くにこ", status: "active", retiredMonth: null, lineIdKeys: ["921eebc494d99915"] },
  { name: "山田さやか", store: "春日院", displayName: "Yamada", kana: "やまだ さやか", status: "active", retiredMonth: null, storeHistory: "姪浜院 〜2026-10 / 春日院 2026-11〜", lineIdKeys: ["75787c90131751e2"] },
  { name: "水城ひろ子", store: "春日院", displayName: "Mizuki", kana: "みずき ひろこ", status: "active", retiredMonth: null, lineIdKeys: ["891754faae5f2d43"] },
  { name: "小田りえ", store: "土橋院", displayName: "小田 利恵", kana: "おだ りえ", status: "active", retiredMonth: null, lineIdKeys: ["d18a82375a9494df"] },
  { name: "中島真優", store: "土橋院", displayName: "中島 真優", kana: "なかしま まゆ", status: "active", retiredMonth: null, lineIdKeys: ["a5b9e13fe2e98c89"] },
  { name: "湯木麻由子", store: "土橋院", displayName: "湯木 麻由子", kana: "ゆき まゆこ", status: "active", retiredMonth: null, lineIdKeys: ["8d559fd19d9cfee3"] },
  { name: "藤原牧子", store: "土橋院", displayName: "藤原 牧子", kana: "ふじわら まきこ", status: "active", retiredMonth: null, lineIdKeys: ["812f4326356ab630"] },
  { name: "阿部楓", store: "福島院", displayName: "Kaede", kana: "あべ かえで", status: "active", retiredMonth: null, lineIdKeys: ["8a94bd7418631c02"] },
  { name: "松野 美香", store: "福島院", displayName: "Mika", kana: "まつの みか", status: "active", retiredMonth: null, lineIdKeys: ["d413790b3e1c872e"] },
  { name: "杉本寛子", store: "福島院", displayName: "Hiroko", kana: "すぎもと ひろこ", status: "active", retiredMonth: null, lineIdKeys: ["a7982e76cd430c93"] },
  { name: "渡利 由恵", store: "福島院", displayName: "Yoshie", kana: "わたり よしえ", status: "active", retiredMonth: null, lineIdKeys: ["0624338209c6c487"] },
  { name: "尾﨑仁美", store: "福島院", displayName: "Hitomi", kana: "おざき ひとみ", status: "retired", retiredMonth: "2026-04", lineIdKeys: ["094ac4d024681b2c"] },
  { name: "木下夕季子", store: "福島院", displayName: "Yukiko", kana: "きのした ゆきこ", status: "active", retiredMonth: null, lineIdKeys: ["8e5c8d00f8792e35"] },
  { name: "齊藤 佳代", store: "福島院", displayName: "Kayo", kana: "さいとう かよ", status: "active", retiredMonth: null, lineIdKeys: ["c3bcd613496b8d47"] },
  { name: "小池明子", store: "堀江院", displayName: "Akiko", kana: "こいけ あきこ", status: "active", retiredMonth: null, lineIdKeys: ["20341fb43c514d4d"] },
  { name: "西本 美華", store: "堀江院", displayName: "Mika", kana: "にしもと みか", status: "retired", retiredMonth: "2026-09", lineIdKeys: ["03087fff4eb8a464"] },
  { name: "谷口 楓", store: "堀江院", displayName: "Kaede", kana: "たにぐち かえで", status: "active", retiredMonth: null, lineIdKeys: ["d1287dd36ecd3f4e"] },
  { name: "末次 優香", store: "堀江院", displayName: "Yu", kana: "すえつぐ ゆうか", status: "active", retiredMonth: null, storeHistory: "福島院 〜2026-09 / 堀江院 2026-10〜", lineIdKeys: ["38d06dfae1de371f"] },
  { name: "安達 まり", store: "堀江院2nd", displayName: "Mimi", kana: "あだち まり", status: "active", retiredMonth: null, lineIdKeys: ["5e9b23d59de27cfc"] },
  { name: "坂手 芳", store: "堀江院2nd", displayName: "坂手", kana: "さかで かおる", status: "retired", retiredMonth: null, lineIdKeys: ["b9f33342cbc72cb4"] },
  { name: "三宅 和美", store: "堀江院2nd", displayName: "Kazumi", kana: "みやけ かずみ", status: "retired", retiredMonth: "2026-03", lineIdKeys: ["aaba20279d0ccd87"] },
  { name: "池内 亜希子", store: "堀江院2nd", displayName: "Aki", kana: "いけうち あきこ", status: "retired", retiredMonth: "2026-04" },
  { name: "天野美奈穂", store: "堀江院2nd", displayName: "Minaho", kana: "あまの みなほ", status: "retired", retiredMonth: null },
  { name: "徳永 さゆり", store: "堀江院2nd", displayName: "Sayuri", kana: "とくなが さゆり", status: "retired", retiredMonth: "2026-08", lineIdKeys: ["684ec5f09c696bb4"] },
  { name: "本吉真優", store: "堀江院2nd", displayName: "Mayu", kana: "もとよし まゆ", status: "active", retiredMonth: null, lineIdKeys: ["74809e65e70976b2"] },
  { name: "満川宏美", store: "堀江院2nd", displayName: "Hiromi", kana: "みつかわ ひろみ", status: "retired", retiredMonth: "2026-07", lineIdKeys: ["11758f9179e2f557"] },
  { name: "伊達ちあき", store: "本通り院", displayName: "伊達 ちあき", kana: "だて ちあき", status: "active", retiredMonth: null, storeHistory: "土橋院 〜2026-12-11 / 本通り院 2026-12-12〜", lineIdKeys: ["e01d25128cd2cc54"] },
  { name: "池田朋子", store: "本通り院", displayName: "ともこ", kana: "", status: "active", retiredMonth: null },
  { name: "金田あゆみ", store: "姪浜院", displayName: "金田 あゆみ", kana: "かねだ あゆみ", status: "active", retiredMonth: null, lineIdKeys: ["bd1676a0773f97ff"] },
  { name: "山口純奈", store: "姪浜院", displayName: "山口 純奈", kana: "やまぐち じゅんな", status: "active", retiredMonth: null, lineIdKeys: ["b60dc63981e06431"] },
  { name: "石橋茜", store: "姪浜院", displayName: "石橋 茜", kana: "いしばし あかね", status: "active", retiredMonth: null, lineIdKeys: ["f74d97a1be2dd071"] },
  { name: "尾上みゆき", store: "姪浜院", displayName: "尾上 みゆき", kana: "おがみ みゆき", status: "active", retiredMonth: null, lineIdKeys: ["19858aaae3f9368d"] },
];

/** 退社者のみ（退社月が入っているもの） */
export const RETIRED_FROM_MASTER = STAFF_MASTER.filter(
  (s): s is StaffMasterEntry & { retiredMonth: string } =>
    s.status === "retired" && !!s.retiredMonth
);
