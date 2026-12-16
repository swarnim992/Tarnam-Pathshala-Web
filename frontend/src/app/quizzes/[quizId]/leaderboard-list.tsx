import { Bi } from "@/components/bi";
import { LotusIcon } from "@/components/icons";
import type { BoardRow } from "@/lib/api";
import { t, type Lang } from "@/lib/i18n";

/** ज्ञान साधक सूची: names and scores only. `me` highlights the visitor's own row. */
export function LeaderboardList({ rows, lang, me, limit }: { rows: BoardRow[]; lang: Lang; me?: string; limit?: number }) {
  const shown = limit ? rows.slice(0, limit) : rows;
  return <section aria-labelledby="board-heading" className="flex flex-col gap-2">
    <h2 id="board-heading" className="sh text-maroon"><LotusIcon size={30} /><span><Bi lang={lang} k="board.title" /></span></h2>
    {shown.length === 0 ? <p className="card muted">{t(lang, "board.empty")}</p> : <ol className="m-0 flex list-none flex-col gap-2 p-0">
      {shown.map((row) => {
        const mine = me !== undefined && row.full_name === me;
        return <li key={`${row.rank}-${row.submitted_at}`} className="row" style={row.rank === 1 ? { background: "#C9962B", borderColor: "#8a6410" } : undefined}>
          <span className={`grid size-9 shrink-0 place-items-center rounded-full text-lg font-bold ${row.rank === 1 ? "bg-maroon text-white" : "bg-cream text-maroon"}`}>{row.rank}</span>
          <span className="min-w-0 flex-1 text-[1.1875rem] font-bold">{row.full_name}{mine ? ` (${t(lang, "board.you")})` : ""}</span>
          <span className="whitespace-nowrap text-[1.1875rem] font-bold">{row.score} / {row.question_count}</span>
        </li>;
      })}
    </ol>}
  </section>;
}
