import { Suspense } from "react";
import Link from "next/link";
import { cookies } from "next/headers";
import { createGuestSession, switchParticipant } from "@/app/actions";
import { PastQuizQuestions } from "./past-quiz-questions";
import { LoadingScreen } from "@/app/loading-screen";
import { getLang, t } from "@/lib/i18n";

type Quiz = { id: string; title: string; description: string | null; chapter: string | null; language: string; status: string; question_count: number; participant_count: number; starts_at: string | null; classroom_name: string | null; duration_minutes: number | null; ends_at: string | null };
type Row = { rank: number; full_name: string; score: number; question_count: number; submitted_at: string };
type PastQuestion = { id: string; position: number; question_text: string; explanation?: string | null; options: { id: string; key: string; text: string; is_correct?: boolean | null }[] };
const apiBase = process.env.BACKEND_API_URL ?? "http://localhost:8000/api/v1";

type PublicQuizPageProps = { params: Promise<{ quizId: string }>; searchParams: Promise<{ error?: string }> };

export default function PublicQuizPage(props: PublicQuizPageProps) {
  return <Suspense fallback={<LoadingScreen title="Opening this quiz" description="Loading its details and scoreboard." />}><PublicQuizContent {...props} /></Suspense>;
}

async function PublicQuizContent({ params, searchParams }: PublicQuizPageProps) {
  const [{ quizId }, notices, cookieStore, lang] = await Promise.all([params, searchParams, cookies(), getLang()]);
  let quiz: Quiz | null = null;
  let leaderboard: Row[] = [];
  let pastQuestions: PastQuestion[] = [];
  let participant: { full_name: string } | null = null;
  let ownAttempt: { id: string; score: number; question_count: number } | null = null;
  const token = cookieStore.get("student_session")?.value;
  try {
    const [quizResponse, boardResponse, profileResponse, attemptResponse] = await Promise.all([
      fetch(`${apiBase}/public/quizzes/${quizId}`, { cache: "no-store" }),
      fetch(`${apiBase}/public/quizzes/${quizId}/leaderboard`, { cache: "no-store" }),
      token ? fetch(`${apiBase}/students/me`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" }) : Promise.resolve(null),
      token ? fetch(`${apiBase}/public/quizzes/${quizId}/my-attempt`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" }) : Promise.resolve(null),
    ]);
    if (quizResponse.ok) quiz = await quizResponse.json() as Quiz;
    if (quiz?.status === "past") {
      const questionsResponse = await fetch(`${apiBase}/public/quizzes/${quizId}/questions`, { cache: "no-store" });
      if (questionsResponse.ok) pastQuestions = await questionsResponse.json() as PastQuestion[];
    }
    if (boardResponse.ok) leaderboard = ((await boardResponse.json()) as { data: Row[] }).data;
    if (profileResponse?.ok) participant = ((await profileResponse.json()) as { data: { full_name: string } }).data;
    if (attemptResponse?.ok) ownAttempt = await attemptResponse.json() as { id: string; score: number; question_count: number };
  } catch {
    // The page stays navigable if the backend is starting up.
  }

  if (!quiz) return <main className="landing-page min-h-screen px-5 py-20 text-center"><h1 className="text-2xl font-semibold">Quiz unavailable</h1><p className="mt-3 text-sm text-[#747982]">We couldn’t load this quiz right now.</p><Link className="mt-6 inline-block text-sm font-semibold text-[#5262b8]" href="/">← Back to quizzes</Link></main>;
  const active = quiz.status === "active";
  const notice = notices.error === "join" ? t(lang, "join.error") : undefined;

  return <main className="landing-page min-h-screen text-[#202a3c]">
    <header className="flex h-[64px] items-center justify-between border-b border-[#dcd8ed] bg-[#f1effb] px-5 sm:px-8"><Link href="/" className="text-sm font-semibold text-[#5262b8] no-underline">← Quiz library</Link><Link href="/login" className="text-xs font-semibold text-[#303a55] no-underline">Teacher sign in ↗</Link></header>
    <div className="mx-auto grid max-w-6xl gap-10 px-5 py-8 sm:px-8 sm:py-12 lg:grid-cols-[1fr_340px]">
      <section>
        <div className="flex items-center gap-2"><span className={`rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-wide ${active ? "bg-[#d8ed72] text-[#202a3c]" : quiz.status === "upcoming" ? "bg-[#ffddd2] text-[#a34f37]" : "bg-[#dedbfa] text-[#5262b8]"}`}>{quiz.status}</span><span className="text-xs text-[#777d85]">{quiz.language === "hi" ? "Hindi" : "English"}</span><span className="rounded-full bg-[#edeeff] px-2.5 py-1 text-[10px] font-semibold text-[#5262b8]">{quiz.classroom_name ?? t(lang, "quiz.publicClass")}</span></div>
        <h1 className="mt-4 max-w-3xl text-[clamp(2rem,5vw,3.4rem)] font-semibold leading-[1.02] tracking-[-.045em]">{quiz.title}</h1>
        <p className="mt-3 line-clamp-2 max-w-[58ch] text-sm leading-6 text-[#687180]">{quiz.description || quiz.chapter || "A Tarnam Pathshala quiz"}</p>
        <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs font-medium text-[#687180]"><span>{quiz.question_count} questions</span>{quiz.duration_minutes && <><span className="text-[#c0bec8]">/</span><span>{quiz.duration_minutes} {t(lang, "quiz.minutes")}</span></>}<span className="text-[#c0bec8]">/</span><span>{quiz.participant_count} {quiz.participant_count === 1 ? "attempt" : "attempts"}</span></div>
        {active && <div className="mt-8 border-t border-[#dcd8ed] pt-6">
          <h2 className="text-xl font-semibold tracking-tight">{ownAttempt ? `You’ve completed this, ${participant?.full_name}.` : participant ? `Ready, ${participant.full_name}?` : t(lang, "join.heading")}</h2>
          {participant ? ownAttempt ? <><p className="mt-2 text-sm text-[#687180]">Your score: {ownAttempt.score} / {ownAttempt.question_count}.</p><Link href={`/quizzes/${quizId}/result/${ownAttempt.id}`} className="mt-5 inline-flex rounded-full bg-[#5262b8] px-5 py-3 text-sm font-semibold text-white no-underline hover:bg-[#414f9b]">See your result →</Link><form action={switchParticipant} className="mt-3"><input type="hidden" name="quiz_id" value={quizId} /><button className="text-xs font-semibold text-[#5262b8]">Switch participant</button></form></> : <><p className="mt-2 text-sm text-[#687180]">This device is set up for {participant.full_name}. One attempt per profile.</p><Link href={`/quizzes/${quizId}/take`} className="mt-5 inline-flex rounded-full bg-[#5262b8] px-5 py-3 text-sm font-semibold text-white no-underline hover:bg-[#414f9b]">Start quiz →</Link><form action={switchParticipant} className="mt-3"><input type="hidden" name="quiz_id" value={quizId} /><button className="text-xs font-semibold text-[#5262b8]">Switch participant</button></form></> : <>
            <p className="mt-2 text-sm text-[#687180]">{t(lang, "join.hint")}</p>
            <form action={createGuestSession} className="mt-5 grid max-w-xl gap-4"><input type="hidden" name="quiz_id" value={quizId} /><label className="grid gap-2 text-xs font-bold text-[#303a55]">{t(lang, "join.name")}<input className="min-h-11 rounded-xl border border-[#d8d6e5] bg-white px-3 text-sm font-normal outline-none focus:border-[#5262b8]" name="full_name" required maxLength={200} autoComplete="name" /></label><label className="grid gap-2 text-xs font-bold text-[#303a55]">{t(lang, "join.mobile")} <span className="font-normal text-[#777d85]">{t(lang, "join.mobileHint")}</span><input className="min-h-11 rounded-xl border border-[#d8d6e5] bg-white px-3 text-sm font-normal outline-none focus:border-[#5262b8]" name="mobile_number" required minLength={7} maxLength={24} inputMode="tel" autoComplete="tel" placeholder="98765 43210" /></label>{notice && <p className="text-sm text-red-700" role="alert">{notice}</p>}<button className="min-h-11 w-fit rounded-full bg-[#f36f55] px-6 text-sm font-bold text-[#202a3c] hover:bg-[#ec5d43]">{t(lang, "join.submit")}</button></form>
          </>}
        </div>}
        {!active && <div className="mt-8 border-t border-[#dcd8ed] pt-5 text-sm text-[#687180]">{quiz.status === "upcoming" ? "This quiz opens later." : "This quiz is closed. Its leaderboard and questions are still available."}</div>}
        {quiz.status === "past" && <PastQuizQuestions questions={pastQuestions} />}
      </section>
      <aside className="h-fit rounded-[22px] bg-[#202a3c] p-5 text-white sm:p-6"><div className="text-[10px] font-bold tracking-[.15em] text-[#d8ed72]">THE SCOREBOARD</div><h2 className="mt-2 text-xl font-semibold">Top participants</h2><p className="mt-1 text-xs text-[#c5cad4]">Names and scores · top 100</p>
        {leaderboard.length ? <ol className="mt-4 divide-y divide-white/10">{leaderboard.map((row) => <li key={`${row.rank}-${row.full_name}-${row.submitted_at}`} className="flex items-center gap-3 py-3"><span className={`grid size-8 place-items-center rounded-full text-xs font-bold ${row.rank === 1 ? "bg-[#d8ed72] text-[#202a3c]" : "bg-white/10 text-white"}`}>{row.rank}</span><span className="min-w-0 flex-1 truncate text-sm font-medium">{row.full_name}</span><strong className="text-sm">{row.score}<span className="text-xs font-normal text-[#c5cad4]">/{row.question_count}</span></strong></li>)}</ol> : <p className="mt-5 rounded-xl bg-white/10 p-4 text-center text-xs text-[#d1d5dc]">No attempts yet. Be the first!</p>}
      </aside>
    </div>
  </main>;
}
