import { Suspense } from "react";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { submitPublicQuizAttempt } from "@/app/actions";
import { LoadingScreen } from "@/app/loading-screen";
import { ActionSubmitButton } from "@/app/action-submit-button";

type Quiz = { id: string; title: string; status: string };
type Question = { id: string; position: number; question_text: string; options: { id: string; key: string; text: string }[] };
const apiBase = process.env.BACKEND_API_URL ?? "http://localhost:8000/api/v1";

type TakeQuizPageProps = { params: Promise<{ quizId: string }>; searchParams: Promise<{ error?: string }> };

export default function TakeQuizPage(props: TakeQuizPageProps) {
  return <Suspense fallback={<LoadingScreen title="Preparing your quiz" description="Loading questions and answer choices." />}><TakeQuizContent {...props} /></Suspense>;
}

async function TakeQuizContent({ params, searchParams }: TakeQuizPageProps) {
  const [{ quizId }, notices, cookieStore] = await Promise.all([params, searchParams, cookies()]);
  const token = cookieStore.get("student_session")?.value;
  if (!token) redirect(`/quizzes/${quizId}`);
  let quiz: Quiz | null = null;
  let questions: Question[] = [];
  let participant: { full_name: string } | null = null;
  try {
    const [quizResponse, questionsResponse, profileResponse] = await Promise.all([
      fetch(`${apiBase}/public/quizzes/${quizId}`, { cache: "no-store" }),
      fetch(`${apiBase}/public/quizzes/${quizId}/questions`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" }),
      fetch(`${apiBase}/students/me`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" }),
    ]);
    if (quizResponse.ok) quiz = await quizResponse.json() as Quiz;
    if (questionsResponse.ok) questions = await questionsResponse.json() as Question[];
    if (profileResponse.ok) participant = ((await profileResponse.json()) as { data: { full_name: string } }).data;
  } catch {
    // Render a retry state below.
  }
  if (!quiz) return <main className="min-h-screen bg-[#f8faf7] p-8 text-center"><h1>Quiz unavailable</h1><Link href="/">Back to quizzes</Link></main>;
  if (!participant) redirect(`/quizzes/${quizId}`);
  if (quiz.status !== "active") redirect(`/quizzes/${quizId}`);
  const error = notices.error === "already-attempted" ? "This browser profile has already submitted this quiz." : notices.error ? "We couldn’t submit your answers. Please try once more." : "";

  return <main className="landing-page min-h-screen px-5 py-6 text-[#202a3c] sm:px-8 sm:py-8">
    <div className="mx-auto max-w-3xl"><header className="flex items-center justify-between border-b border-[#dcd8ed] pb-4"><Link href={`/quizzes/${quizId}`} className="text-sm font-bold text-[#5262b8] no-underline">← Quiz details</Link><span className="max-w-[45%] truncate text-xs text-[#777d85]">Taking as {participant.full_name}</span></header>
      <div className="mt-6"><div className="text-[10px] font-bold tracking-[.15em] text-[#e76850]">YOUR ATTEMPT <span className="mx-1 text-[#bab6ce]">/</span> {questions.length} QUESTIONS</div><h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">{quiz.title}</h1><p className="mt-1 text-sm text-[#687180]">Choose one answer for each question. Skipping is okay.</p></div>
      {questions.length === 0 ? <div className="mt-7 border-y border-[#dcd8ed] py-8 text-sm text-[#687180]">Questions could not be loaded. Refresh the page to try again.</div> : <form action={submitPublicQuizAttempt} className="mt-5"><input type="hidden" name="quiz_id" value={quizId} />{questions.map((question, index) => <fieldset key={question.id} className="border-b border-[#dcd8ed] py-5 sm:py-6"><input type="hidden" name="question_id" value={question.id} /><legend className="w-full text-[16px] font-semibold leading-6"><span className="mr-3 inline-grid size-8 place-items-center rounded-full bg-[#d8ed72] align-middle text-xs font-bold text-[#202a3c]">{String(index + 1).padStart(2, "0")}</span>{question.question_text}</legend><div className="mt-4 grid gap-2 sm:grid-cols-2">{question.options.map((option) => <label key={option.id} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-[#dedbea] bg-white/65 px-3 py-2.5 text-sm transition hover:border-[#8b88cf] hover:bg-white has-[:checked]:border-[#5262b8] has-[:checked]:bg-[#edeeff]"><input className="size-4 accent-[#5262b8]" type="radio" name={`option_${question.id}`} value={option.id} /><span className="text-[10px] font-bold uppercase text-[#85899a]">{option.key}</span><span className="leading-5">{option.text}</span></label>)}</div></fieldset>)}
        {error && <p className="mt-4 rounded-xl bg-[#ffddd2] p-3 text-sm text-[#8f392c]" role="alert">{error}</p>}
        <div className="sticky bottom-3 mt-5 flex items-center justify-between gap-4 rounded-2xl bg-[#202a3c] p-3 text-white shadow-lg"><span className="px-2 text-xs text-[#d5d8df]" role="status" aria-live="polite">{questions.length} questions · ready to submit</span><ActionSubmitButton className="min-h-11 rounded-xl bg-[#d8ed72] px-5 text-sm font-bold text-[#202a3c] hover:bg-[#cde45d] disabled:cursor-wait disabled:opacity-75" pendingLabel="Submitting answers…">Submit answers</ActionSubmitButton></div>
      </form>}
    </div>
  </main>;
}
