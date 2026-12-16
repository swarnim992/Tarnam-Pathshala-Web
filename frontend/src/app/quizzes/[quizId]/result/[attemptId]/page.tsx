import { Suspense } from "react";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { LoadingScreen } from "@/app/loading-screen";
import { getLang, t } from "@/lib/i18n";

type ReviewQuestion = { id: string; question_text: string; explanation?: string | null; is_correct?: boolean | null; options: { id: string; key: string; text: string; is_correct?: boolean | null; selected: boolean }[] };
type Result = { id: string; quiz_id: string; full_name: string; score: number; correct_count: number; question_count: number; submitted_at: string; answers_released?: boolean; review?: ReviewQuestion[] };
const apiBase = process.env.BACKEND_API_URL ?? "http://localhost:8000/api/v1";
type Props = { params: Promise<{ quizId: string; attemptId: string }> };

export default function AttemptResultPage(props: Props) {
  return <Suspense fallback={<LoadingScreen title="Finding your result" description="Getting your score and answer review ready." />}><Content {...props} /></Suspense>;
}

async function Content({ params }: Props) {
  const [{ quizId, attemptId }, lang] = await Promise.all([params, getLang()]);
  const token = (await cookies()).get("student_session")?.value;
  if (!token) redirect(`/quizzes/${quizId}`);
  let result: Result | null = null;
  try {
    const response = await fetch(`${apiBase}/public/attempts/${attemptId}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
    if (response.status === 401 || response.status === 404) redirect(`/quizzes/${quizId}`);
    if (response.ok) result = await response.json() as Result;
  } catch (error) { if (error && typeof error === "object" && "digest" in error) throw error; }
  if (!result || result.quiz_id !== quizId) return <main className="landing-page p-8 text-center"><h1>Result unavailable</h1><Link className="text-[#5262b8]" href="/">Back to quizzes</Link></main>;
  const scorePercent = Math.round((result.score / Math.max(1, result.question_count)) * 100);
  return <main className="landing-page min-h-screen px-5 py-8 text-[#202a3c] sm:px-8"><p className="mx-auto mb-3 max-w-3xl rounded-xl bg-[#edf5d8] px-4 py-3 text-center text-sm font-semibold text-[#36805d]" role="status">Your answers were submitted successfully.</p><section className="relative mx-auto max-w-3xl overflow-hidden rounded-[28px] bg-[#202a3c] px-6 py-8 text-center text-white sm:px-10 sm:py-10"><span className="absolute -right-10 -top-16 size-52 rounded-full border-[28px] border-[#d8ed72] opacity-80" aria-hidden="true"/><div className="relative"><div className="text-[10px] font-bold tracking-[.17em] text-[#d8ed72]">QUIZ COMPLETE</div><h1 className="mt-2 text-2xl font-semibold">Nice work, {result.full_name}!</h1><p className="mt-7 text-6xl font-bold tracking-[-.05em]">{result.score}<span className="ml-1 text-2xl font-medium tracking-normal text-[#c5cad4]">/ {result.question_count}</span></p><p className="mt-2 text-sm text-[#d1d5dc]">{result.correct_count} correct answers</p><div className="mx-auto mt-5 h-2 max-w-xs overflow-hidden rounded-full bg-white/15"><div className="h-full rounded-full bg-[#d8ed72]" style={{ width: `${scorePercent}%` }}/></div><div className="mt-8 flex flex-wrap justify-center gap-2"><Link href={`/quizzes/${quizId}`} className="rounded-full bg-[#d8ed72] px-5 py-3 text-sm font-bold text-[#202a3c] no-underline">See leaderboard</Link><Link href="/" className="rounded-full bg-white/10 px-5 py-3 text-sm font-semibold text-white no-underline">More quizzes</Link></div></div></section>{result.review?.length ? <section className="mx-auto mt-8 max-w-3xl"><div className="mb-3 flex items-end justify-between"><h2 className="text-xl font-semibold">{t(lang, "result.review")}</h2><span className="text-xs text-[#777d85]">{result.review.length} questions</span></div>{!result.answers_released && <p className="mb-3 rounded-xl bg-[#fff6e0] px-4 py-3 text-sm font-medium text-[#7a5a14]" role="note">{t(lang, "result.hiddenUntilClose")}</p>}<div className="divide-y divide-[#dcd8ed]">{result.review.map((q, index) => <article key={q.id} className="py-5">{result.answers_released && <div className={`text-[10px] font-bold uppercase tracking-wide ${q.is_correct ? "text-[#36805d]" : "text-[#c25545]"}`}>{q.is_correct ? t(lang, "result.correct") : t(lang, "result.incorrect")} / Question {index + 1}</div>}<h3 className="mt-2 font-semibold">{result.answers_released ? "" : `${index + 1}. `}{q.question_text}</h3><ul className="mt-3 grid gap-2 sm:grid-cols-2">{q.options.map(option => <li key={option.id} className={`rounded-xl border p-3 text-sm ${option.is_correct ? "border-[#9bc479] bg-[#edf5d8]" : option.selected ? (result.answers_released ? "border-[#f1a394] bg-[#ffebe4]" : "border-[#b9b6e0] bg-[#efeefc]") : "border-[#dedbea] bg-white/55"}`}><b>{option.key}.</b> {option.text}{option.is_correct && <span className="ml-2 text-xs font-semibold text-[#36805d]">{t(lang, "result.correct")}</span>}{option.selected && !option.is_correct && <span className={`ml-2 text-xs font-semibold ${result.answers_released ? "text-[#c25545]" : "text-[#5262b8]"}`}>{t(lang, "result.yourAnswer")}</span>}</li>)}</ul>{q.explanation && <p className="mt-3 rounded-lg bg-white/70 p-3 text-sm leading-relaxed text-[#4a5568]"><strong>{t(lang, "result.explanation")}:</strong> {q.explanation}</p>}</article>)}</div></section> : null}</main>;
}
