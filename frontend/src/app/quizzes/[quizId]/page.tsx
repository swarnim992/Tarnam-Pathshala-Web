import { Suspense } from "react";
import Link from "next/link";
import { cookies } from "next/headers";
import { createGuestSession, switchParticipant } from "@/app/actions";
import { PastQuizQuestions } from "./past-quiz-questions";

type Quiz = { id: string; title: string; description: string | null; chapter: string | null; language: string; status: string; question_count: number; participant_count: number; starts_at: string | null };
type Row = { rank: number; full_name: string; score: number; question_count: number; submitted_at: string };
type PastQuestion = { id: string; position: number; question_text: string; options: { id: string; key: string; text: string; is_correct?: boolean | null }[] };
const apiBase = process.env.BACKEND_API_URL ?? "http://localhost:8000/api/v1";

type PublicQuizPageProps = { params: Promise<{ quizId: string }>; searchParams: Promise<{ error?: string }> };

export default function PublicQuizPage(props: PublicQuizPageProps) {
  return <Suspense fallback={<main className="min-h-screen bg-[#f8faf7] p-8 text-center" aria-busy="true">Loading quiz…</main>}><PublicQuizContent {...props} /></Suspense>;
}

async function PublicQuizContent({ params, searchParams }: PublicQuizPageProps) {
  const [{ quizId }, notices, cookieStore] = await Promise.all([params, searchParams, cookies()]);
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

  if (!quiz) return <main className="min-h-screen bg-[#f8faf7] px-5 py-20 text-center text-[#26342e]"><h1 className="text-2xl font-semibold">Quiz unavailable</h1><p className="mt-3 text-sm text-[#838b85]">We couldn’t load this quiz right now.</p><Link className="mt-6 inline-block text-sm font-semibold text-[#45684f]" href="/">← Back to quizzes</Link></main>;
  const active = quiz.status === "active";
  const notice = notices.error === "join" ? "We could not start your participant profile. Check your details and try again." : undefined;

  return <main className="min-h-screen bg-[#f8faf7] text-[#26342e]">
    <header className="flex h-[68px] items-center justify-between border-b border-[#e7ece6] bg-white px-5 sm:px-10"><Link href="/" className="text-sm font-semibold text-[#45684f] no-underline">← All quizzes</Link><Link href="/login" className="text-xs font-semibold text-[#45684f] no-underline">Teacher / admin login</Link></header>
    <div className="mx-auto grid max-w-6xl gap-7 px-5 py-8 sm:px-8 lg:grid-cols-[1fr_340px] lg:py-12">
      <section>
        <span className={`rounded-full px-3 py-1 text-[10px] font-bold capitalize ${active ? "bg-[#edf5ed] text-[#527b5b]" : quiz.status === "upcoming" ? "bg-[#fbf3e8] text-[#a87a43]" : "bg-[#f1f2f0] text-[#727a73]"}`}>{quiz.status}</span>
        <h1 className="mt-5 text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">{quiz.title}</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[#737f76]">{quiz.description || quiz.chapter || "Take this quiz and see how you do."}</p>
        <p className="mt-5 text-xs text-[#89938c]">{quiz.question_count} questions · {quiz.language === "hi" ? "Hindi" : "English"} · {quiz.participant_count} attempts</p>
        {active && <div className="mt-8 rounded-2xl border border-[#e5ebe4] bg-white p-5 sm:p-7">
          <h2 className="text-lg font-semibold">{ownAttempt ? `Already completed, ${participant?.full_name}.` : participant ? `Ready, ${participant.full_name}?` : "Ready to take the quiz?"}</h2>
          {participant ? ownAttempt ? <><p className="mt-2 text-sm text-[#838b85]">Your score is {ownAttempt.score} out of {ownAttempt.question_count}. A participant profile can submit one attempt per quiz.</p><Link href={`/quizzes/${quizId}/result/${ownAttempt.id}`} className="mt-5 inline-flex rounded-lg bg-[#355d49] px-5 py-3 text-sm font-semibold text-white no-underline">View your result →</Link><form action={switchParticipant} className="mt-3"><input type="hidden" name="quiz_id" value={quizId} /><button className="text-xs font-semibold text-[#52705a]">Use a different name/profile</button></form></> : <><p className="mt-2 text-sm text-[#838b85]">This browser is set up as {participant.full_name}. You can submit one attempt for this quiz profile.</p><Link href={`/quizzes/${quizId}/take`} className="mt-5 inline-flex rounded-lg bg-[#355d49] px-5 py-3 text-sm font-semibold text-white no-underline">Start quiz →</Link><form action={switchParticipant} className="mt-3"><input type="hidden" name="quiz_id" value={quizId} /><button className="text-xs font-semibold text-[#52705a]">Use a different name/profile</button></form></> : <>
            <p className="mt-2 text-sm text-[#838b85]">Enter your name and mobile number to begin. No OTP or account is needed.</p>
            <form action={createGuestSession} className="mt-5 grid max-w-xl gap-4"><input type="hidden" name="quiz_id" value={quizId} /><label className="grid gap-2 text-xs font-semibold text-[#46544b]">Full name<input className="min-h-11 rounded-lg border border-[#dfe6df] px-3 text-sm font-normal outline-none focus:border-[#78977d]" name="full_name" required maxLength={200} autoComplete="name" /></label><label className="grid gap-2 text-xs font-semibold text-[#46544b]">Mobile number <span className="font-normal text-[#89938c]">10-digit Indian number or include country code</span><input className="min-h-11 rounded-lg border border-[#dfe6df] px-3 text-sm font-normal outline-none focus:border-[#78977d]" name="mobile_number" required minLength={7} maxLength={24} inputMode="tel" autoComplete="tel" placeholder="98765 43210" /></label>{notice && <p className="text-sm text-red-700" role="alert">{notice}</p>}<button className="min-h-11 rounded-lg bg-[#355d49] px-5 text-sm font-semibold text-white hover:bg-[#294b39]">Continue to quiz →</button></form>
          </>}
        </div>}
        {!active && <div className="mt-8 rounded-xl border border-[#e5ebe4] bg-white p-5 text-sm text-[#737f76]">{quiz.status === "upcoming" ? "This quiz is scheduled for a later time." : "This quiz is closed. You can still view its leaderboard and questions."}</div>}
        {quiz.status === "past" && <PastQuizQuestions questions={pastQuestions} />}
      </section>
      <aside className="rounded-2xl border border-[#e5ebe4] bg-white p-5 sm:p-6"><div className="text-[10px] font-bold tracking-[.17em] text-[#718077]">LEADERBOARD</div><h2 className="mt-2 text-xl font-semibold">Top participants</h2><p className="mt-1 text-xs text-[#89938c]">Names and scores only · top 100</p>
        {leaderboard.length ? <ol className="mt-5 divide-y divide-[#eff1ed]">{leaderboard.map((row) => <li key={`${row.rank}-${row.full_name}-${row.submitted_at}`} className="flex items-center gap-3 py-3"><span className="grid size-8 place-items-center rounded-full bg-[#eef4ef] text-xs font-bold text-[#45684f]">{row.rank}</span><span className="min-w-0 flex-1 truncate text-sm font-medium">{row.full_name}</span><strong className="text-sm">{row.score}<span className="text-xs font-normal text-[#89938c]">/{row.question_count}</span></strong></li>)}</ol> : <p className="mt-6 rounded-lg bg-[#f8faf7] p-4 text-center text-xs text-[#89938c]">No attempts yet. Be the first!</p>}
      </aside>
    </div>
  </main>;
}
