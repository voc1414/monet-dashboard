/**
 * 店の窓【理想】の下。席数・理想社員・理想パートを変える。
 * url が空のあいだは編集ボタンを出さない。
 * 担当者名は state だけ。localStorage / sessionStorage / URL には置かない。console にも出さない。
 * 元の数字に戻すときも、担当者名は保存しない。
 */
import { useState } from "react";
import { UNDECIDED } from "@/lib/recruitSummary";
import {
  IDEAL_EDITOR_MESSAGE,
  IDEAL_PREP_MESSAGE,
  IDEAL_RANGE_MESSAGE,
  IDEAL_SAVE_NOTE,
  changedColumns,
  idealSyncReady,
  idealSyncUrl,
  parseEditorName,
  parseIdealInput,
  postIdealChange,
  type IdealValues,
} from "@/lib/idealSync";

function fieldText(value: number | null): string {
  return value === null ? "" : String(value);
}

export function RecruitIdealEditor({
  store,
  values,
  url = idealSyncUrl(),
  startOpen = false,
}: {
  store: string;
  values: IdealValues;
  /** テストから受け口を渡す。本番は idealSync.json */
  url?: string;
  startOpen?: boolean;
}) {
  const ready = idealSyncReady(url);
  const [open, setOpen] = useState(ready && startOpen);
  const [seats, setSeats] = useState(fieldText(values.seats));
  const [idealStaff, setIdealStaff] = useState(fieldText(values.idealStaff));
  const [idealPart, setIdealPart] = useState(fieldText(values.idealPart));
  const [editor, setEditor] = useState("");
  const [notice, setNotice] = useState("");
  const [sending, setSending] = useState(false);

  if (store === UNDECIDED) return null;
  if (!ready) {
    return (
      <p className="px-1 text-xs text-muted-foreground" data-testid="ideal-sync-preparing">
        {IDEAL_PREP_MESSAGE}
      </p>
    );
  }

  function restoreOriginal() {
    setSeats(fieldText(values.seats));
    setIdealStaff(fieldText(values.idealStaff));
    setIdealPart(fieldText(values.idealPart));
  }

  async function save() {
    if (parseEditorName(editor) === "invalid") {
      setNotice(IDEAL_EDITOR_MESSAGE);
      return;
    }
    const seatsN = parseIdealInput(seats);
    const staffN = parseIdealInput(idealStaff);
    const partN = parseIdealInput(idealPart);
    if (seatsN === "invalid" || staffN === "invalid" || partN === "invalid") {
      setNotice(IDEAL_RANGE_MESSAGE);
      return;
    }
    const after = { seats: seatsN, idealStaff: staffN, idealPart: partN };
    if (Object.keys(changedColumns(values, after)).length === 0) {
      setNotice("変わった列はありません");
      return;
    }
    setSending(true);
    const result = await postIdealChange({ url, store, editor, before: values, after });
    setSending(false);
    setNotice(result.message);
  }

  const editorMissing = editor.trim() === "";

  return (
    <div className="space-y-2 px-1" data-testid="ideal-sync-editor">
      <p className="text-xs text-muted-foreground" data-testid="ideal-sync-note">
        {IDEAL_SAVE_NOTE}
      </p>
      {open ? (
        <div className="space-y-2">
          <label className="flex items-center justify-between gap-3 text-sm">
            <span>席数</span>
            <input
              inputMode="numeric"
              value={seats}
              placeholder="未設定"
              aria-label="席数"
              className="w-24 rounded-md border border-border bg-white px-2 py-1 text-right text-sm tabular-nums"
              onChange={(e) => setSeats(e.target.value)}
            />
          </label>
          <label className="flex items-center justify-between gap-3 text-sm">
            <span>理想社員</span>
            <input
              inputMode="numeric"
              value={idealStaff}
              placeholder="自動"
              aria-label="理想社員"
              className="w-24 rounded-md border border-border bg-white px-2 py-1 text-right text-sm tabular-nums"
              onChange={(e) => setIdealStaff(e.target.value)}
            />
          </label>
          <label className="flex items-center justify-between gap-3 text-sm">
            <span>理想パート</span>
            <input
              inputMode="numeric"
              value={idealPart}
              placeholder="自動"
              aria-label="理想パート"
              className="w-24 rounded-md border border-border bg-white px-2 py-1 text-right text-sm tabular-nums"
              onChange={(e) => setIdealPart(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="text-xs text-muted-foreground underline"
            data-testid="ideal-sync-reset"
            onClick={restoreOriginal}
          >
            元の数字に戻す
          </button>
          <label className="flex items-center justify-between gap-3 text-sm">
            <span>担当者名</span>
            <input
              type="text"
              autoComplete="off"
              maxLength={20}
              value={editor}
              aria-label="担当者名"
              data-testid="ideal-sync-editor-name"
              className="w-40 rounded-md border border-border bg-white px-2 py-1 text-sm"
              onChange={(e) => setEditor(e.target.value)}
            />
          </label>
          <button
            type="button"
            disabled={sending || editorMissing}
            className="text-sm font-medium underline disabled:opacity-50"
            data-testid="ideal-sync-save"
            onClick={() => void save()}
          >
            保存
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="text-sm font-medium underline"
          data-testid="ideal-sync-edit"
          onClick={() => setOpen(true)}
        >
          席数・理想を変える
        </button>
      )}
      {notice ? (
        <p className="text-xs text-muted-foreground" data-testid="ideal-sync-notice">
          {notice}
        </p>
      ) : null}
    </div>
  );
}
