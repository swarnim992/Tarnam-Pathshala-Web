import Link from "next/link";
import { Suspense } from "react";
import { ParticipantShell } from "@/components/participant-shell";
import { Bi } from "@/components/bi";
import { BookIcon, ChevronRight, ClockIcon, LotusIcon, PencilIcon } from "@/components/icons";
import { LoadingScreen } from "@/app/loading-screen";
import { apiGet, type ClassChip, type PublicQuiz, type QuizList } from "@/lib/api";
import { formatClock, formatDayTime } from "@/lib/format";
import { getLang, t, type Lang } from "@/lib/i18n";
import { formatDuration } from "@/lib/i18n/dict";

type Search = { classroom_id?: string; older?: string; more?: string };

function homeHref(classroom: string, older = false, more = false) {
  const params = new URLSearchParams();
  if (classroom) params.set("classroom_id", classroom);
  if (older) params.set("older", "1");
  if (more) params.set("more", "1");
  const query = params.toString();
  return query ? `/?${query}` : "/";
}

function classLabel(quiz: PublicQuiz, lang: Lang) {
  return quiz.classroom_name ?? t(lang, "quiz.publicClass");
}

function ActiveCard({ quiz, lang, now }: { quiz: PublicQuiz; lang: Lang; now: Date }) {
  return <section className="card" style={{ borderWidth: 3 }} aria-label={quiz.title}>
    <div className="flex items-center gap-2 font-bold text-maroon"><BookIcon size={26} /><div><Bi lang={lang} k="home.today" /></div></div>
    <h2 className="my-2.5 text-[1.75rem] leading-snug">{quiz.title}</h2>
    <span className="tag">{classLabel(quiz, lang)}</span>
    <div className="my-3 flex flex-col gap-1.5">
      <div className="flex items-center gap-2"><PencilIcon size={22} />{quiz.question_count} {t(lang, "quiz.count")}{quiz.duration_minutes ? ` · ${formatDuration(lang, quiz.duration_minutes)}` : ""}</div>
      <div className="flex items-center gap-2"><ClockIcon size={22} />{quiz.ends_at ? (lang === "hi" ? `${formatDayTime(quiz.ends_at, now, lang)} ${t(lang, "home.openUntil")}` : `${t(lang, "home.openUntil")} ${formatDayTime(quiz.ends_at, now, lang)}`) : t(lang, "home.openTillTeacher")}</div>
    </div>
    <Link href={`/quizzes/${quiz.id}`} className="btn"><ChevronRight size={24} /><span><Bi lang={lang} k="home.start" /></span></Link>
  </section>;
}

function QuizRow({ quiz, lang, now, kind }: { quiz: PublicQuiz; lang: Lang; now: Date; kind: "upcoming" | "past" }) {
  const when = kind === "upcoming"
    ? quiz.starts_at ? formatDayTime(quiz.starts_at, now, lang) : ""
    : quiz.ends_at ? formatDayTime(quiz.ends_at, now, lang) : `${quiz.participant_count} ${t(lang, "home.participated")}`;
  return <Link href={`/quizzes/${quiz.id}`} className="row row-link">
    <span className="min-w-0 flex-1"><span className="block text-lg font-bold leading-snug">{quiz.title}</span><span className="muted block">{classLabel(quiz, lang)}{when ? ` · ${when}` : ""}</span></span>
    <span className="tag shrink-0">{kind === "past" ? t(lang, "home.answers") : formatClock(quiz.starts_at ?? quiz.published_at, lang)}</span>
  </Link>;
}

async function HomeContent({ searchParams }: { searchParams: Promise<Search> }) {
  const [params, lang] = await Promise.all([searchParams, getLang()]);
  const classroom = typeof params.classroom_id === "string" ? params.classroom_id.trim() : "";
  const older = params.older === "1";
  const more = params.more === "1";
  const filter = classroom ? `&classroom_id=${encodeURIComponent(classroom)}` : "";
  const [active, upcoming, past, classes] = await Promise.all([
    apiGet<QuizList>(`/public/quizzes?status=active&page_size=10${filter}`),
    apiGet<QuizList>(`/public/quizzes?status=upcoming&page_size=${more ? 30 : 5}${filter}`),
    apiGet<QuizList>(`/public/quizzes?status=past&page_size=${older ? 30 : 5}${filter}`),
    apiGet<{ data: ClassChip[] }>("/public/classrooms"),
  ]);
  const now = new Date();
  const chips = [{ id: "", name: t(lang, "home.chipAll") }, ...(classes?.data ?? []), { id: "public", name: t(lang, "home.chipPublic") }];
  const apiDown = !active && !upcoming && !past;

  return <ParticipantShell lang={lang}>
    <div className="flex items-center gap-3 text-gold"><LotusIcon size={44} /><div><h1 className="text-[2.125rem] leading-tight">{t(lang, "home.greeting")}</h1><div className="muted">{t(lang, "home.greetingSub")}</div></div></div>
    <div className="mand" aria-hidden="true" />
    {apiDown ? <div className="card" role="alert"><h2 className="text-2xl"><Bi lang={lang} k="home.unavailable" /></h2><p className="muted mt-1.5">{t(lang, "home.unavailableHint")}</p></div> : <>
      <nav aria-label={t(lang, "home.classes")} className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1.5 pt-0.5">
        {chips.map((chip) => <Link key={chip.id || "all"} href={homeHref(chip.id)} className="chip" aria-current={classroom === chip.id ? "true" : undefined}>{chip.name}</Link>)}
      </nav>
      {active && active.data.length > 0 ? active.data.map((quiz) => <ActiveCard key={quiz.id} quiz={quiz} lang={lang} now={now} />) : <div className="card"><p className="font-semibold"><Bi lang={lang} k="home.noToday" /></p></div>}
      {upcoming && upcoming.data.length > 0 && <>
        <h2 className="sh"><Bi lang={lang} k="home.upcoming" /></h2>
        {upcoming.data.map((quiz) => <QuizRow key={quiz.id} quiz={quiz} lang={lang} now={now} kind="upcoming" />)}
        {!more && upcoming.total > upcoming.data.length && <Link href={homeHref(classroom, older, true)} className="btn btn-outline !min-h-14"><span><Bi lang={lang} k="home.olderUpcoming" /></span></Link>}
      </>}
      {past && past.data.length > 0 && <>
        <h2 className="sh"><Bi lang={lang} k="home.past" /></h2>
        {past.data.map((quiz) => <QuizRow key={quiz.id} quiz={quiz} lang={lang} now={now} kind="past" />)}
        {!older && past.total > past.data.length && <Link href={homeHref(classroom, true, more)} className="btn btn-outline !min-h-14"><span><Bi lang={lang} k="home.older" /></span></Link>}
      </>}
    </>}
  </ParticipantShell>;
}

export default function Home({ searchParams }: { searchParams: Promise<Search> }) {
  return <Suspense fallback={<LoadingScreen title="लोड हो रहा है…" description="कृपया प्रतीक्षा करें।" />}><HomeContent searchParams={searchParams} /></Suspense>;
}
