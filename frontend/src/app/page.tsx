import Link from "next/link";
import { Suspense } from "react";
import { ParticipantShell } from "@/components/participant-shell";
import { Bi } from "@/components/bi";
import { CalendarIcon, ClockIcon, PlayIcon, TrophyIcon } from "@/components/icons";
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

function Ring({ count, max = 20 }: { count: number; max?: number }) {
  const r = 34, c = 2 * Math.PI * r;
  const frac = Math.min(1, Math.max(0.08, count / max));
  return <span className="ring-wrap" style={{ width: 84, height: 84 }}>
    <svg width="84" height="84" viewBox="0 0 84 84" aria-hidden="true" focusable="false">
      <defs><linearGradient id="home-ring" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#E8731A" /><stop offset="1" stopColor="#D9485F" /></linearGradient></defs>
      <circle cx="42" cy="42" r={r} fill="none" stroke="#F3E6D6" strokeWidth="7" />
      <circle cx="42" cy="42" r={r} fill="none" stroke="url(#home-ring)" strokeWidth="7" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - frac)} transform="rotate(-90 42 42)" />
    </svg>
    <span className="ring-num">{count}</span>
  </span>;
}

function timeLeft(endsAt: string | null, now: Date, lang: Lang) {
  if (!endsAt) return null;
  const mins = Math.floor((new Date(endsAt).getTime() - now.getTime()) / 60000);
  if (mins <= 0) return null;
  const h = Math.floor(mins / 60), m = mins % 60;
  if (lang === "hi") return `${h > 0 ? `${h} घं ` : ""}${m} मि शेष`;
  return `${h > 0 ? `${h} h ` : ""}${m} min left`;
}

function ActiveCard({ quiz, lang, now }: { quiz: PublicQuiz; lang: Lang; now: Date }) {
  const left = timeLeft(quiz.ends_at, now, lang);
  return <section className="gb" aria-label={quiz.title}><div className="card flex flex-col gap-4">
    <div className="flex items-center justify-between gap-2"><div className="font-bold text-maroon"><Bi lang={lang} k="home.today" /></div>{left && <span className="tp"><ClockIcon size={18} />{left}</span>}</div>
    <div className="flex items-center gap-4"><Ring count={quiz.question_count} /><h2 className="min-w-0 text-[1.5rem] leading-snug">{quiz.title}</h2></div>
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2"><span className="tag">{classLabel(quiz, lang)}</span><span className="muted">{quiz.question_count} {t(lang, "quiz.count")}{quiz.duration_minutes ? ` · ${formatDuration(lang, quiz.duration_minutes)}` : ""}</span></div>
    <div className="muted flex items-center gap-2"><ClockIcon size={20} />{quiz.ends_at ? (lang === "hi" ? `${formatDayTime(quiz.ends_at, now, lang)} ${t(lang, "home.openUntil")}` : `${t(lang, "home.openUntil")} ${formatDayTime(quiz.ends_at, now, lang)}`) : t(lang, "home.openTillTeacher")}</div>
    <Link href={`/quizzes/${quiz.id}`} className="btn"><PlayIcon size={24} /><span><Bi lang={lang} k="home.start" /></span></Link>
  </div></section>;
}

function QuizRow({ quiz, lang, now, kind }: { quiz: PublicQuiz; lang: Lang; now: Date; kind: "upcoming" | "past" }) {
  const when = kind === "upcoming"
    ? quiz.starts_at ? formatDayTime(quiz.starts_at, now, lang) : ""
    : quiz.ends_at ? formatDayTime(quiz.ends_at, now, lang) : `${quiz.participant_count} ${t(lang, "home.participated")}`;
  return <Link href={`/quizzes/${quiz.id}`} className="row row-link">
    <span className="min-w-0 flex-1"><span className="block text-[1.25rem] font-semibold leading-snug">{quiz.title}</span><span className="muted block">{classLabel(quiz, lang)}{when ? ` · ${when}` : ""}</span></span>
    <span className={kind === "past" ? "chip shrink-0" : "tag shrink-0"}>{kind === "past" ? t(lang, "home.answers") : formatClock(quiz.starts_at ?? quiz.published_at, lang)}</span>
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
    <div><h1 className="text-[1.875rem] leading-tight">{t(lang, "home.greeting")}</h1><div className="text-[1.1875rem] text-[#4A3426]">{t(lang, "home.greetingSub")}</div></div>
    
    {apiDown ? <div className="card" role="alert"><h2 className="text-2xl"><Bi lang={lang} k="home.unavailable" /></h2><p className="muted mt-1.5">{t(lang, "home.unavailableHint")}</p></div> : <>
      <nav aria-label={t(lang, "home.classes")} className="flex flex-wrap gap-2.5">
        {chips.map((chip) => <Link key={chip.id || "all"} href={homeHref(chip.id)} className="chip" aria-current={classroom === chip.id ? "true" : undefined}>{chip.name}</Link>)}
      </nav>
      {active && active.data.length > 0 ? active.data.map((quiz) => <ActiveCard key={quiz.id} quiz={quiz} lang={lang} now={now} />) : <div className="card"><p className="font-semibold"><Bi lang={lang} k="home.noToday" /></p></div>}
      {upcoming && upcoming.data.length > 0 && <>
        <h2 className="sh"><CalendarIcon size={24} /><span><Bi lang={lang} k="home.upcoming" /></span></h2>
        {upcoming.data.map((quiz) => <QuizRow key={quiz.id} quiz={quiz} lang={lang} now={now} kind="upcoming" />)}
        {!more && upcoming.total > upcoming.data.length && <Link href={homeHref(classroom, older, true)} className="btn btn-outline !min-h-14"><span><Bi lang={lang} k="home.olderUpcoming" /></span></Link>}
      </>}
      {past && past.data.length > 0 && <>
        <h2 className="sh"><TrophyIcon size={24} /><span><Bi lang={lang} k="home.past" /></span></h2>
        {past.data.map((quiz) => <QuizRow key={quiz.id} quiz={quiz} lang={lang} now={now} kind="past" />)}
        {!older && past.total > past.data.length && <Link href={homeHref(classroom, true, more)} className="btn btn-outline !min-h-14"><span><Bi lang={lang} k="home.older" /></span></Link>}
      </>}
    </>}
  </ParticipantShell>;
}

export default function Home({ searchParams }: { searchParams: Promise<Search> }) {
  return <Suspense fallback={<LoadingScreen title="लोड हो रहा है…" description="कृपया प्रतीक्षा करें।" />}><HomeContent searchParams={searchParams} /></Suspense>;
}
