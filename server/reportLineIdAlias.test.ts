import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { extractLineIds, lineIdKey, sha256Hex } from "../client/src/lib/lineIdKey";
import { buildReportLineIdResolver } from "../client/src/lib/stylistAlias";
// @ts-expect-error 生成スクリプト側の .mjs（型なし）
import { lineIdKeysOf } from "../scripts/lib/lineIdKey.mjs";

const idA = "U" + "a1".repeat(16);
const idB = "U" + "b2".repeat(16);
const staff = {
  name: "徳永 さくら", store: "東店", displayName: "Sakura", kana: "とくなが さくら", status: "retired",
  lineIdKeys: [lineIdKey(idA)],
};
const other = { name: "青木 花子", store: "東店", displayName: "Hanako", kana: "あおき はなこ", status: "active" };
const row = (name: string, lineUserId = idA, storeNormalized = "東店") => ({ name, lineUserId, storeNormalized });

describe("LINE ユーザーIDの照合キー", () => {
  it("SHA-256 が標準の値と同じ", () => {
    expect(sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(sha256Hex("")).toBe(createHash("sha256").update("").digest("hex"));
    const long = "あ".repeat(100);
    expect(sha256Hex(long)).toBe(createHash("sha256").update(long).digest("hex"));
  });
  it("画面側と生成スクリプト側で同じキーになり、大文字小文字や前後の空白に左右されない", () => {
    expect(lineIdKey(idA)).toHaveLength(16);
    expect(lineIdKeysOf(idA)).toEqual([lineIdKey(idA)]);
    expect(lineIdKey(" " + ("U" + idA.slice(1).toUpperCase()) + " ")).toBe(lineIdKey(idA));
    expect(lineIdKeysOf(`${idB}\n${idA}, ${idA}`)).toEqual([lineIdKey(idA), lineIdKey(idB)].sort());
    expect(extractLineIds(`${idA} / ${idB}`)).toEqual([idA, idB]);
  });
  it("形が違う値はキーにしない", () => {
    expect(lineIdKey("")).toBe("");
    expect(lineIdKey("12345")).toBe("");
    expect(lineIdKey(idA + "0")).toBe("");
    expect(lineIdKeysOf(null)).toEqual([]);
  });
});

describe("月末報告書の名前が揃っていなくても LINE ユーザーIDで本人にする", () => {
  const resolve = buildReportLineIdResolver([staff, other]);
  it("名前に余計な文字が付いていても、LINE IDの本人の表示名にする", () => {
    expect(resolve(row("sakura  ホットペッパー"))).toBe("Sakura");
    expect(resolve(row("さっちゃん"))).toBe("Sakura");
  });
  it("移籍した店舗の報告でも本人にする（店舗は書き換えない）", () => {
    expect(resolve(row("さっちゃん", idA, "西店"))).toBe("Sakura");
  });
  it("名前で本人と分かるときは何もしない（今までの名前の照合のまま）", () => {
    expect(resolve(row("sakura"))).toBeUndefined();
    expect(resolve(row("徳永さくら"))).toBeUndefined();
    expect(resolve(row("Sakura"))).toBeUndefined();
  });
  it("同じ店舗の別の人の名前が書かれていたら名前を優先する（代わりに送った等）", () => {
    expect(resolve(row("Hanako"))).toBeUndefined();
    expect(resolve(row("あおき はなこ"))).toBeUndefined();
  });
  it("名簿に無いLINE ID・形の違う値・2人に同じキーがあるときは使わない", () => {
    expect(resolve(row("さっちゃん", idB))).toBeUndefined();
    expect(resolve(row("さっちゃん", ""))).toBeUndefined();
    const twice = buildReportLineIdResolver([staff, { ...other, lineIdKeys: [lineIdKey(idA)] }]);
    expect(twice(row("さっちゃん"))).toBeUndefined();
  });
  it("名簿のどこにもLINE IDが無ければ何もしない", () => {
    expect(buildReportLineIdResolver([other])(row("さっちゃん"))).toBeUndefined();
  });
});
