/**
 * 照合の最終実行時刻。26時間を過ぎたとき、不一致・データなしがあるときは赤。
 * 問題が無いときは緑の帯にせず、時刻だけを出す（データ点検と同じ。直すことが無い緑帯は出さない）。
 * 出すのは要約だけ。項目の値は出さない。
 */
import { useEffect, useState } from "react";
import { withBasePath } from "@/lib/basePath";
import { parseVerifyFile, verifyBanner, type VerifyFile } from "@/lib/verifyFreshness";

export default function VerifyFreshness() {
  const [file, setFile] = useState<VerifyFile | null | undefined>(undefined);

  useEffect(() => {
    const ac = new AbortController();
    const timer = window.setTimeout(() => ac.abort(), 15000);
    fetch(withBasePath("/verify/latest.json"), { cache: "no-store", signal: ac.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("bad"))))
      .then((raw) => setFile(parseVerifyFile(raw)))
      .catch(() => setFile(null))
      .finally(() => window.clearTimeout(timer));
    return () => {
      window.clearTimeout(timer);
      ac.abort();
    };
  }, []);

  if (file === undefined) return null;
  const banner = verifyBanner(file, new Date());
  if (banner.tone === "quiet") {
    return (
      <p data-testid="verify-freshness" className="mb-4 text-sm text-muted-foreground [word-break:auto-phrase]">
        {banner.lines[0]}
      </p>
    );
  }
  return (
    <div
      data-testid="verify-freshness"
      role="status"
      className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 [word-break:auto-phrase] [text-wrap:pretty]"
    >
      {banner.lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
    </div>
  );
}
