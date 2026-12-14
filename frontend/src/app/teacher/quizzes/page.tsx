import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { io } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { TeacherContentLoading } from "@/app/teacher/loading-content";
import { deleteQuiz } from "@/app/actions";

type Quiz = { id: string; title: string; language: string; chapter: string | null; status: string; updated_at: string };

async function QuizzesContent() {
  await io();
  let supabase;
  try { supabase = await createSupabaseServerClient(); } catch { redirect("/login?setup=1"); }
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: { session } } = await supabase.auth.getSession();
  const teacherName = String(user.user_metadata?.full_name ?? user.email?.split("@")[0] ?? "Teacher");
  const apiBase = process.env.BACKEND_API_URL ?? "http://localhost:8000/api/v1";
  let quizzes: Quiz[] = [];
  let error = "";
  try {
    const response = await fetch(`${apiBase}/quizzes`, { headers: { Authorization: `Bearer ${session?.access_token}` }, cache: "no-store" });
    if (response.ok) quizzes = (await response.json() as { data: Quiz[] }).data;
    else error = "Quizzes could not be loaded. Please refresh or try again later.";
  } catch { error = "The API is not connected. Start FastAPI and try again."; }
  const formatDate = (value: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(value));

  return <>
    <section className="section-heading"><div><div className="section-kicker">YOUR LIBRARY</div><h2>My quizzes</h2></div><Link className="primary-button" href="/teacher/quizzes/new"><span>＋</span> Create a quiz</Link></section>
    {error && <p className="api-notice">{error}</p>}
    <section className="quiz-list" aria-label="All quizzes">
      {quizzes.length === 0 && !error ? <div className="empty-quizzes"><span>✳</span><strong>No quizzes in your library yet</strong><p>Create a draft to begin building your first source-grounded quiz.</p><Link className="text-link" href="/teacher/quizzes/new">Create your first quiz →</Link></div> : quizzes.map((quiz, index) => <article className="quiz-row" key={quiz.id}><span className={`quiz-art ${["mint", "peach", "lavender"][index % 3]}`}><span>{["❋", "अ", "☼"][index % 3]}</span></span><div className="quiz-details"><h3><Link className="quiz-title-link" href={`/teacher/quizzes/${quiz.id}`}>{quiz.title}</Link></h3><p>{quiz.chapter ? `${quiz.chapter} · ` : ""}{quiz.language === "hi" ? "Hindi" : "English"}</p></div><div className="quiz-meta"><span className={`status-pill ${quiz.status === "published" ? "published" : quiz.status === "completed" ? "completed" : "draft"}`}><i />{quiz.status}</span></div><span className="quiz-updated">{formatDate(quiz.updated_at)}</span></article>)}
    </section>
    {quizzes.length > 0 && <section className="mt-4 space-y-2" aria-label="Quiz deletion"><h3>Manage quizzes</h3>{quizzes.map((quiz) => <form key={`delete-${quiz.id}`} action={deleteQuiz} onSubmit={(event) => { if (!window.confirm(`Delete ${quiz.title}? It will be hidden but its history will be retained.`)) event.preventDefault(); }}><input type="hidden" name="quiz_id" value={quiz.id} /><button className="danger-button" type="submit">Delete {quiz.title}</button></form>)}</section>}
  </>;
}

export default function TeacherQuizzesPage() { return <Suspense fallback={<TeacherContentLoading label="your quizzes" />}><QuizzesContent /></Suspense>; }
