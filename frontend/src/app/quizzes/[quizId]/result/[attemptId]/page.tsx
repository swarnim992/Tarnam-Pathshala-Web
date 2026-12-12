import { Suspense } from "react";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

type ReviewQuestion = { id: string; question_text: string; is_correct: boolean; options: { id: string; key: string; text: string; is_correct: boolean; selected: boolean }[] };
type Result = { id: string; quiz_id: string; full_name: string; score: number; correct_count: number; question_count: number; submitted_at: string; review?: ReviewQuestion[] };
const apiBase = process.env.BACKEND_API_URL ?? "http://localhost:8000/api/v1";
type Props = { params: Promise<{ quizId: string; attemptId: string }> };

export default function AttemptResultPage(props: Props) {
  return <Suspense fallback={<main className="min-h-screen bg-[#f8faf7] p-8 text-center">Loading result…</main>}><Content {...props} /></Suspense>;
}

async function Content({ params }: Props) {
  const { quizId, attemptId } = await params;
  const token = (await cookies()).get("student_session")?.value;
  if (!token) redirect(`/quizzes/${quizId}`);
  let result: Result | null = null;
  try {
    const response = await fetch(`${apiBase}/public/attempts/${attemptId}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
    if (response.status === 401 || response.status === 404) redirect(`/quizzes/${quizId}`);
    if (response.ok) result = await response.json() as Result;
  } catch (error) { if (error && typeof error === "object" && "digest" in error) throw error; }
  if (!result || result.quiz_id !== quizId) return <main className="p-8 text-center"><h1>Result unavailable</h1><Link href="/">Back to quizzes</Link></main>;
  return <main className="min-h-screen bg-[#f8faf7] px-5 py-10 text-[#26342e]"><section className="mx-auto max-w-3xl rounded-2xl border border-[#e5ebe4] bg-white p-7 text-center sm:p-10"><div className="text-[10px] font-bold tracking-[.17em] text-[#718077]">ATTEMPT SUBMITTED</div><h1 className="mt-2 text-2xl font-semibold">Well done, {result.full_name}!</h1><p className="mt-7 text-5xl font-semibold text-[#355d49]">{result.score}<span className="text-2xl font-normal text-[#89938c]"> / {result.question_count}</span></p><p className="mt-2 text-sm text-[#838b85]">{result.correct_count} correct answers</p><div className="mt-8 flex justify-center gap-3"><Link href={`/quizzes/${quizId}`} className="rounded-lg bg-[#355d49] px-4 py-3 text-sm font-semibold text-white no-underline">View leaderboard</Link><Link href="/" className="rounded-lg border px-4 py-3 text-sm font-semibold text-[#45684f] no-underline">More quizzes</Link></div></section>{result.review?.length ? <section className="mx-auto mt-7 grid max-w-3xl gap-4"><h2 className="text-xl font-semibold">Answer review</h2>{result.review.map((q, index) => <article key={q.id} className="rounded-xl border border-[#e5ebe4] bg-white p-5"><div className={`text-xs font-bold ${q.is_correct ? "text-[#527b5b]" : "text-[#b14d40]"}`}>{q.is_correct ? "Correct" : "Incorrect"} · Question {index + 1}</div><h3 className="mt-2 font-semibold">{q.question_text}</h3><ul className="mt-3 grid gap-2">{q.options.map(option => <li key={option.id} className={`rounded-lg border p-3 text-sm ${option.is_correct ? "border-[#a9c6ab] bg-[#edf5ed]" : option.selected ? "border-[#e5aaa1] bg-[#fff1ef]" : "border-[#edf0eb]"}`}><b>{option.key}.</b> {option.text}{option.is_correct && <span className="ml-2 text-xs font-semibold text-[#527b5b]">Correct answer</span>}{option.selected && !option.is_correct && <span className="ml-2 text-xs font-semibold text-[#b14d40]">Your answer</span>}</li>)}</ul></article>)}</section> : null}</main>;
}
