import Link from "next/link";
import { Suspense } from "react";
import { LoadingScreen } from "@/app/loading-screen";
import { Bi } from "@/components/bi";
import { ChevronLeft, ChevronRight, LotusIcon } from "@/components/icons";
import { HomeLink, ParticipantShell } from "@/components/participant-shell";
import { apiGet, type ClassChip, type MonthlyRow } from "@/lib/api";
import { currentMonth, monthLabel, shiftMonth } from "@/lib/format";
import { getLang, t } from "@/lib/i18n";

type Search = { classroom_id?: string; month?: string };

function href(classroom: string, month: string) {
  const params = new URLSearchParams();
  if (classroom) params.set("classroom_id", classroom);
  params.set("month", month);
  return `/leaderboard?${params}`;
}

async function Content({ searchParams }: { searchParams: Promise<Search> }) {
  const [params, lang] = await Promise.all([searchParams, getLang()]);
  const requested = /^\d{4}-(0[1-9]|1[0-2])$/.test(params.month ?? "") ? params.month! : "";
  const classroom = typeof params.classroom_id === "string" ? params.classroom_id.trim() : "";
  const query = new URLSearchParams();
  if (requested) query.set("month", requested);
  if (classroom) query.set("classroom_id", classroom);
  const [board, classes] = await Promise.all([
    apiGet<{ data: MonthlyRow[]; month?: string }>(`/public/leaderboard/monthly?${query}`),
    apiGet<{ data: ClassChip[] }>("/public/classrooms"),
  ]);
  const thisMonth = currentMonth(new Date());
  const month = requested || board?.month || thisMonth;
  const chips = [{ id: "", name: t(lang, "home.chipAll") }, ...(classes?.data ?? []), { id: "public", name: t(lang, "home.chipPublic") }];

  return <ParticipantShell lang={lang}>
    <div><h1 className="sh text-[1.75rem] text-maroon"><LotusIcon size={34} /><span><Bi lang={lang} k="board.monthlyTitle" /></span></h1><p className="muted mt-1">{t(lang, "board.monthlyHint")}</p></div>
    <nav aria-label={t(lang, "home.classes")} className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1.5 pt-0.5">
      {chips.map((chip) => <Link key={chip.id || "all"} href={href(chip.id, month)} className="chip" aria-current={classroom === chip.id ? "true" : undefined}>{chip.name}</Link>)}
    </nav>
    <nav aria-label="month" className="flex items-center justify-between gap-2">
      <Link href={href(classroom, shiftMonth(month, -1))} className="chip" aria-label={t(lang, "board.prevMonth")}><ChevronLeft size={20} /></Link>
      <strong className="text-xl">{monthLabel(month, lang)}</strong>
      {month < thisMonth ? <Link href={href(classroom, shiftMonth(month, 1))} className="chip" aria-label={t(lang, "board.nextMonth")}><ChevronRight size={20} /></Link> : <span className="w-12" />}
    </nav>
    {!board ? <p className="card muted" role="alert">{t(lang, "board.unavailable")}</p> : board.data.length === 0 ? <p className="card muted">{t(lang, "board.monthlyEmpty")}</p> : <ol className="m-0 flex list-none flex-col gap-2 p-0">
      {board.data.map((row) => <li key={`${row.rank}-${row.full_name}`} className="row" style={row.rank === 1 ? { background: "#C9962B", borderColor: "#8a6410" } : undefined}>
        <span className={`grid size-9 shrink-0 place-items-center rounded-full text-lg font-bold ${row.rank === 1 ? "bg-maroon text-white" : "bg-cream text-maroon"}`}>{row.rank}</span>
        <span className="min-w-0 flex-1"><span className="block text-[1.1875rem] font-bold">{row.full_name}</span><span className="muted block">{row.quizzes_taken} {t(lang, "board.quizzes")}</span></span>
        <span className="whitespace-nowrap text-[1.1875rem] font-bold">{row.total_score} / {row.total_questions}</span>
      </li>)}
    </ol>}
    <HomeLink lang={lang} />
  </ParticipantShell>;
}

export default function MonthlyLeaderboardPage({ searchParams }: { searchParams: Promise<Search> }) {
  return <Suspense fallback={<LoadingScreen title="लोड हो रहा है…" description="कृपया प्रतीक्षा करें।" />}><Content searchParams={searchParams} /></Suspense>;
}
