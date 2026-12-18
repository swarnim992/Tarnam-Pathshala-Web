import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { SBi } from "@/components/sbi";
import { TeacherContentLoading } from "@/app/teacher/loading-content";
import { QuizActionButton, ShareBox } from "@/app/teacher/quiz-controls";
import { TimingEditor } from "@/app/teacher/timing-editor";
import { apiGet, type BoardRow } from "@/lib/api";
import { formatDayTime } from "@/lib/format";
import { isForgotten, requireStaff, staffFetch, type StaffQuiz } from "@/lib/staff";
import { getLang } from "@/lib/i18n";
import { stateKey, ts, versionOf } from "@/lib/i18n/staff";

async function ResultsContent({ params, searchParams }: { params: Promise<{ quizId: string }>; searchParams: Promise<{ error?: string }> }) {
  await connection();
  const [{ quizId }, query, staff, lang] = await Promise.all([params, searchParams, requireStaff(), getLang()]);
  const quiz = await staffFetch<{ data: StaffQuiz }>(staff.token, `/quizzes/${quizId}`);
  if (!quiz.ok && quiz.status === 404) notFound();
  if (!quiz.ok) return <p className="err" role="alert">{ts(lang, "apiDown")}</p>;
  const q = quiz.data.data;
  if (q.state === "draft") redirect(`/teacher/quizzes/${quizId}/review`);
  const board = await apiGet<{ data: BoardRow[] }>(`/public/quizzes/${quizId}/leaderboard`);
  const rows = board?.data ?? [];
  const now = new Date();
  const back = `/teacher/quizzes/${quizId}`;
  const version = versionOf(lang, q);
  return <>
    <div><h1 className="text-[1.75rem] leading-tight">{q.title}</h1>
      {version && q.released_from_quiz_id && <Link href={`/teacher/quizzes/${q.released_from_quiz_id}`} className="tag mt-1">{version}</Link>}
      <p className="muted mt-1">{q.classroom_name ?? ts(lang, "public")} · <span className="tag">{ts(lang, stateKey(q.state))}</span> · {q.participant_count} {ts(lang, "participated")}</p>
      {q.starts_at && <p className="muted">{ts(lang, "opensAt")}: {formatDayTime(q.starts_at, now, lang)}</p>}
      {q.ends_at && <p className="muted">{ts(lang, "closesAt")}: {formatDayTime(q.ends_at, now, lang)}</p>}
    </div>
    {query.error && <p className="err" role="alert">{ts(lang, "actionFailed")}</p>}
    {isForgotten(q, now) && <p className="ex">{ts(lang, "openLong")}</p>}
    <div className="actions">
      {q.state === "active" && <QuizActionButton lang={lang} quizId={q.id} kind="end" label={ts(lang, "end")} confirmKey="confirmEnd" variant="danger" returnTo={back} />}
      {q.state === "upcoming" && <QuizActionButton lang={lang} quizId={q.id} kind="start" label={ts(lang, "startNow")} confirmKey="confirmStart" variant="primary" returnTo={back} />}
      {(q.state === "upcoming" || q.state === "active") && <TimingEditor key={q.version} lang={lang} quiz={q} />}
      <QuizActionButton lang={lang} quizId={q.id} kind="copy" label={ts(lang, "releaseAgain")} returnTo={back} />
      <Link href={`/quizzes/${q.id}`} className="btn btn-sm btn-outline">{ts(lang, "viewPublic")}</Link>
    </div>
    {q.state !== "past" && <section className="card flex flex-col gap-2"><h2 className="sh"><SBi lang={lang} k="share" /></h2><ShareBox lang={lang} quizId={q.id} title={q.title} /></section>}
    <h2 className="sh"><SBi lang={lang} k="leaderboard" /></h2>
    {rows.length === 0 ? <div className="card"><p className="font-semibold">{ts(lang, "noAttempts")}</p></div>
      : rows.map((row) => <div key={row.rank} className="row"><span className="ltr">{row.rank}</span><span className="min-w-0 flex-1 font-semibold">{row.full_name}</span><span className="font-bold">{row.score} / {row.question_count}</span></div>)}
  </>;
}

export default function QuizResultsPage(props: { params: Promise<{ quizId: string }>; searchParams: Promise<{ error?: string }> }) {
  return <Suspense fallback={<TeacherContentLoading label="results" />}><ResultsContent {...props} /></Suspense>;
}
