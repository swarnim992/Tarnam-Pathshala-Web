import { Suspense } from "react";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { submitPublicQuizAttempt } from "@/app/actions";

type Quiz = { id: string; title: string; status: string };
type Question = { id: string; position: number; question_text: string; options: { id: string; key: string; text: string }[] };
const apiBase = process.env.BACKEND_API_URL ?? "http://localhost:8000/api/v1";

type TakeQuizPageProps = { params: Promise<{ quizId: string }>; searchParams: Promise<{ error?: string }> };

export default function TakeQuizPage(props: TakeQuizPageProps) {
  return <Suspense fallback={<main className="min-h-screen bg-[#f8faf7] p-8 text-center" aria-busy="true">Loading quiz…</main>}><TakeQuizContent {...props} /></Suspense>;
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

  return <main className="min-h-screen bg-[#f8faf7] px-5 py-8 text-[#26342e] sm:px-8">
    <div className="mx-auto max-w-3xl"><header className="flex items-center justify-between"><Link href={`/quizzes/${quizId}`} className="text-sm font-semibold text-[#45684f] no-underline">← Quiz details</Link><span className="text-xs text-[#89938c]">Taking as {participant.full_name}</span></header>
      <div className="mt-8"><div className="text-[10px] font-bold tracking-[.17em] text-[#718077]">YOUR ATTEMPT</div><h1 className="mt-2 text-3xl font-semibold tracking-tight">{quiz.title}</h1><p className="mt-2 text-sm text-[#838b85]">Answer each question, then submit once. You can leave a question blank.</p></div>
      {questions.length === 0 ? <div className="mt-7 rounded-xl border border-[#e5ebe4] bg-white p-6 text-sm text-[#737f76]">Questions could not be loaded. Refresh the page to try again.</div> : <form action={submitPublicQuizAttempt} className="mt-7 grid gap-4"><input type="hidden" name="quiz_id" value={quizId} />{questions.map((question, index) => <fieldset key={question.id} className="rounded-2xl border border-[#e5ebe4] bg-white p-5 sm:p-6"><input type="hidden" name="question_id" value={question.id} /><legend className="w-full text-base font-semibold leading-6"><span className="mr-2 text-xs font-bold text-[#78917c]">{String(index + 1).padStart(2, "0")}</span>{question.question_text}</legend><div className="mt-4 grid gap-2">{question.options.map((option) => <label key={option.id} className="flex cursor-pointer items-start gap-3 rounded-lg border border-[#edf0eb] p-3 text-sm hover:bg-[#f8faf7]"><input className="mt-0.5 accent-[#355d49]" type="radio" name={`option_${question.id}`} value={option.id} /><span className="grid size-6 shrink-0 place-items-center rounded-md bg-[#f0f4ef] text-[10px] font-bold text-[#526d57]">{option.key}</span><span>{option.text}</span></label>)}</div></fieldset>)}
        {error && <p className="rounded-lg bg-[#fff1ef] p-3 text-sm text-[#9d4035]" role="alert">{error}</p>}
        <div className="sticky bottom-3 flex items-center justify-between gap-4 rounded-xl border border-[#e5ebe4] bg-white/95 p-3 shadow-lg backdrop-blur"><span className="text-xs text-[#838b85]">{questions.length} questions</span><button className="rounded-lg bg-[#355d49] px-5 py-3 text-sm font-semibold text-white hover:bg-[#294b39]">Submit answers</button></div>
      </form>}
    </div>
  </main>;
}
