import { Suspense } from "react";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { LoadingScreen } from "@/app/loading-screen";
import { Bi } from "@/components/bi";
import { HomeLink, ParticipantShell } from "@/components/participant-shell";
import { apiGet, type PublicQuiz, type Question } from "@/lib/api";
import { getLang, t } from "@/lib/i18n";
import { QuizRunner } from "./quiz-runner";

type Props = { params: Promise<{ quizId: string }> };

export default function TakeQuizPage(props: Props) {
  return <Suspense fallback={<LoadingScreen title="प्रश्न तैयार हो रहे हैं…" description="कृपया प्रतीक्षा करें।" />}><TakeQuizContent {...props} /></Suspense>;
}

async function TakeQuizContent({ params }: Props) {
  const [{ quizId }, cookieStore, lang] = await Promise.all([params, cookies(), getLang()]);
  const token = cookieStore.get("student_session")?.value;
  if (!token) redirect(`/quizzes/${quizId}`);
  const [quiz, questions, profile, attempt] = await Promise.all([
    apiGet<PublicQuiz>(`/public/quizzes/${quizId}`),
    apiGet<Question[]>(`/public/quizzes/${quizId}/questions`, token),
    apiGet<{ data: { full_name: string } }>("/students/me", token),
    apiGet<{ id: string }>(`/public/quizzes/${quizId}/my-attempt`, token),
  ]);
  if (attempt) redirect(`/quizzes/${quizId}/result/${attempt.id}`);
  if (quiz && quiz.status !== "active") redirect(`/quizzes/${quizId}`);
  if (quiz && !profile) redirect(`/quizzes/${quizId}`);

  if (!quiz || !questions || questions.length === 0) return <ParticipantShell lang={lang}>
    <div className="card" role="alert"><h1 className="text-2xl"><Bi lang={lang} k="quiz.unavailable" /></h1><p className="muted mt-2">{t(lang, "take.noQuestions")}</p></div>
    <Link href={`/quizzes/${quizId}/take`} className="btn"><span><Bi lang={lang} k="quiz.unavailableHint" /></span></Link>
    <HomeLink lang={lang} />
  </ParticipantShell>;

  return <ParticipantShell lang={lang}>
    <QuizRunner lang={lang} quizId={quizId} title={quiz.title} endsAt={quiz.ends_at} participant={profile?.data.full_name ?? ""} questions={questions.map((q) => ({ id: q.id, text: q.question_text, options: q.options.map((o) => ({ id: o.id, key: o.key, text: o.text })) }))} />
  </ParticipantShell>;
}
