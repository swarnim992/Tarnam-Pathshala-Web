import { Bi } from "@/components/bi";
import { TrophyIcon } from "@/components/icons";
import { LeaderRow } from "@/components/leader-row";
import type { BoardRow } from "@/lib/api";
import { t, type Lang } from "@/lib/i18n";

/** ज्ञान साधक सूची: names and scores only. `me` highlights the visitor's own row. */
export function LeaderboardList({ rows, lang, me, limit }: { rows: BoardRow[]; lang: Lang; me?: string; limit?: number }) {
  const shown = limit ? rows.slice(0, limit) : rows;
  return <section aria-labelledby="board-heading" className="flex flex-col gap-2">
    <h2 id="board-heading" className="sh"><TrophyIcon size={28} /><span><Bi lang={lang} k="board.title" /></span></h2>
    {shown.length === 0 ? <p className="card muted">{t(lang, "board.empty")}</p> : <ol className="m-0 flex list-none flex-col gap-2 p-0">
      {shown.map((row) => <LeaderRow key={`${row.rank}-${row.submitted_at}`} rank={row.rank} name={`${row.full_name}${me !== undefined && row.full_name === me ? ` (${t(lang, "board.you")})` : ""}`} score={`${row.score} / ${row.question_count}`} mine={me !== undefined && row.full_name === me} />)}
    </ol>}
  </section>;
}
