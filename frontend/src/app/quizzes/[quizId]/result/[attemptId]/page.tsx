import { Suspense } from "react";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

type Result = { id: string; quiz_id: string; full_name: string; score: number; correct_count: number; question_count: number; submitted_at: string };
const apiBase = process.env.BACKEND_API_URL ?? "http://localhost:8000/api/v1";

type AttemptResultPageProps = { params: Promise<{ quizId: string; attemptId: string }> };

export default function AttemptResultPage(props: AttemptResultPageProps) {
  return <Suspense fallback={<main className="min-h-screen bg-[#f8faf7] p-8 text-center" aria-busy="true">Loading result…</main>}><AttemptResultContent {...props} /></Suspense>;
}

async function AttemptResultContent({ params }: AttemptResultPageProps) {
  const { quizId, attemptId } = await params;
  const token = (await cookies()).get("student_session")?.value;
  if (!token) redirect(`/quizzes/${quizId}`);
  let result: Result | null = null;
  try {
    const response = await fetch(`${apiBase}/public/attempts/${attemptId}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
    if (response.status === 401 || response.status === 404) redirect(`/quizzes/${quizId}`);
    if (response.ok) result = await response.json() as Result;
  } catch (error) {
    if (error && typeof error === "object" && "digest" in error) throw error;
  }
  if (!result || result.quiz_id !== quizId) return <main className="min-h-screen bg-[#f8faf7] p-8 text-center"><h1>Result unavailable</h1><Link href="/">Back to quizzes</Link></main>;
  return <main className="grid min-h-screen place-items-center bg-[#f8faf7] px-5 py-10 text-[#26342e]"><section className="w-full max-w-lg rounded-2xl border border-[#e5ebe4] bg-white p-7 text-center sm:p-10"><span className="mx-auto grid size-14 place-items-center rounded-full bg-[#edf5ed] text-2xl text-[#527b5b]">✓</span><div className="mt-5 text-[10px] font-bold tracking-[.17em] text-[#718077]">ATTEMPT SUBMITTED</div><h1 className="mt-2 text-2xl font-semibold">Well done, {result.full_name}!</h1><p className="mt-7 text-5xl font-semibold tracking-tight text-[#355d49]">{result.score}<span className="text-2xl font-normal text-[#89938c]"> / {result.question_count}</span></p><p className="mt-2 text-sm text-[#838b85]">{result.correct_count} correct answers</p><div className="mt-8 grid gap-3 sm:grid-cols-2"><Link href={`/quizzes/${quizId}`} className="rounded-lg bg-[#355d49] px-4 py-3 text-sm font-semibold text-white no-underline">View leaderboard</Link><Link href="/" className="rounded-lg border border-[#dfe6df] px-4 py-3 text-sm font-semibold text-[#45684f] no-underline">More quizzes</Link></div></section></main>;
}
