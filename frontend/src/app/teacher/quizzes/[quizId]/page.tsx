import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { TeacherContentLoading } from "@/app/teacher/loading-content";
import { getTaggableClassrooms } from "@/lib/classrooms";
import { QuizEditor, type EditorQuestion, type EditorQuiz, type EditorSource } from "./quiz-editor";

type ApiEnvelope<T> = { data: T };

type QuizDetailPageProps = { params: Promise<{ quizId: string }>; searchParams: Promise<{ started?: string; saved?: string; deleted?: string; generated?: string; source?: string; published?: string; ended?: string; error?: string }> };

export default function QuizDetailPage(props: QuizDetailPageProps) {
  return <Suspense fallback={<TeacherContentLoading label="your quiz" />}><QuizDetailContent {...props} /></Suspense>;
}

async function QuizDetailContent({ params, searchParams }: QuizDetailPageProps) {
  await connection();
  const [{ quizId }, notices] = await Promise.all([params, searchParams]);
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) redirect("/login");

  const apiBase = process.env.BACKEND_API_URL ?? "http://localhost:8000/api/v1";
  const headers = { Authorization: `Bearer ${session.access_token}` };
  let quizResponse: Response;
  let questionsResponse: Response;
  let sourcesResponse: Response;
  try {
    [quizResponse, questionsResponse, sourcesResponse] = await Promise.all([
      fetch(`${apiBase}/quizzes/${quizId}`, { headers, cache: "no-store" }),
      fetch(`${apiBase}/quizzes/${quizId}/questions`, { headers, cache: "no-store" }),
      fetch(`${apiBase}/quizzes/${quizId}/sources`, { headers, cache: "no-store" }),
    ]);
  } catch {
    return <section className="form-panel workspace-form-panel"><h1>API unavailable</h1><p className="form-intro">Start the FastAPI server to load this saved quiz and its questions.</p><Link className="text-link" href="/teacher/quizzes">Back to quizzes</Link></section>;
  }
  if (quizResponse.status === 404 || questionsResponse.status === 404 || sourcesResponse.status === 404) notFound();
  if (quizResponse.status === 401 || questionsResponse.status === 401 || sourcesResponse.status === 401) redirect("/login");
  if (quizResponse.status === 403 || questionsResponse.status === 403 || sourcesResponse.status === 403) {
    return <section className="form-panel workspace-form-panel"><h1>Teacher access required</h1><p className="form-intro">Your Supabase account needs an active teacher or administrator profile in the Pathshala database.</p><Link className="text-link" href="/teacher/quizzes">Back to quizzes</Link></section>;
  }
  if (!quizResponse.ok || !questionsResponse.ok || !sourcesResponse.ok) {
    return <section className="form-panel workspace-form-panel"><h1>Could not load this draft</h1><p className="form-intro">Please return to your quiz library and try again.</p><Link className="text-link" href="/teacher/quizzes">Back to quizzes</Link></section>;
  }
  const { data: quiz } = await quizResponse.json() as ApiEnvelope<EditorQuiz>;
  const { data: questions } = await questionsResponse.json() as ApiEnvelope<EditorQuestion[]>;
  const { data: sources } = await sourcesResponse.json() as ApiEnvelope<EditorSource[]>;
  const notice = notices.started ? "The quiz is now open to participants." : notices.saved === "details" ? "Quiz details saved." : notices.ended ? "The quiz is now closed. Its public leaderboard remains available." : notices.published ? "This quiz is published as an immutable version." : notices.generated ? `${notices.generated} AI-assisted question drafts were added. Review every question and answer before publishing.` : notices.source === "added" ? "Your source text is saved." : notices.source === "deleted" ? "The source was removed." : notices.saved ? "Your question is saved." : notices.deleted ? "The question was removed." : notices.error === "publish" ? "The quiz could not be published. Add at least one valid question, then reload and try again." : notices.error === "details" ? "Quiz details could not be saved. Check the class and duration." : notices.error === "start" ? "The quiz could not be started. It may already be open." : notices.error === "end" ? "The quiz could not be ended. It may already be closed or not yet open." : notices.error ? "The requested change could not be saved." : undefined;
  const classrooms = quiz.status === "draft" ? await getTaggableClassrooms() : [];
  return <QuizEditor quiz={quiz} questions={questions} sources={sources} classrooms={classrooms} notice={notice} />;
}
