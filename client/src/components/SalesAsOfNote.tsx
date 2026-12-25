/** 売上が何日分までの数字かを出す1行。言葉の途中で折り返さないよう、かたまりごとに並べる */
import { AlertTriangle } from "lucide-react";
import type { AsOfLine } from "@/lib/salesAsOf";

export function SalesAsOfNote({ line, className = "" }: { line: AsOfLine; className?: string }) {
  return (
    <p
      data-testid="sales-as-of"
      data-warn={line.warn ? "1" : "0"}
      className={`flex items-start gap-1.5 text-sm leading-snug ${line.warn ? "font-bold text-amber-700" : "text-muted-foreground"} ${className}`}
    >
      {line.warn && <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />}
      <span>
        {line.parts.map((part, i) => (
          <span key={i} className="inline-block">
            {part}
          </span>
        ))}
      </span>
    </p>
  );
}
