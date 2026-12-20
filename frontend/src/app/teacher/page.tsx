import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { SparkleIcon } from "@/components/icons";
import { SBi } from "@/components/sbi";
import { TeacherContentLoading } from "@/app/teacher/loading-content";
import { QuizActionButton, ShareToggle } from "@/app/teacher/quiz-controls";
import { isForgotten, requireStaff, staffFetch, type StaffQuiz } from "@/lib/staff";
import { formatClock, formatDayTime } from "@/lib/format";
import { getLang, type Lang } from "@/lib/i18n";
import { ts, versionOf } from "@/lib/i18n/staff";

function classLabel(quiz: StaffQuiz, lang: Lang) {
  return quiz.classroom_name ?? ts(lang, "public");
}

function Meta({ quiz, lang, now }: { quiz: StaffQuiz; lang: Lang; now: Date }) {
  const parts = [classLabel(quiz, lang)];
  if (quiz.state === "upcoming" && quiz.starts_at) parts.push(formatDayTime(quiz.starts_at, now, lang));
  if (quiz.state === "active") parts.push(quiz.ends_at ? (lang === "hi" ? `${formatClock(quiz.ends_at, lang)} ${ts(lang, "until")}` : `${ts(lang, "until")} ${formatClock(quiz.ends_at, lang)}`) : ts(lang, "openTillEnd"));
  if (quiz.state === "past" && quiz.ends_at) parts.push(formatDayTime(quiz.ends_at, now, lang));
  if (quiz.state === "past" || quiz.state === "active") parts.push(`${quiz.participant_count} ${ts(lang, "participated")}`);
  const version = versionOf(lang, quiz);
  return <>
    {version && <span className="tag self-start">{version}</span>}
    <span className="muted block">{parts.join(" · ")}</span>
  </>;
}

function Row({ quiz, lang, now }: { quiz: StaffQuiz; lang: Lang; now: Date }) {
  const draft = quiz.state === "draft";
  return <article className="row-col">
    <Link href={draft ? `/teacher/quizzes/${quiz.id}/review` : `/teacher/quizzes/${quiz.id}`} className="block text-[1.25rem] font-semibold leading-snug">{quiz.title}</Link>
    <Meta quiz={quiz} lang={lang} now={now} />
    {isForgotten(quiz, now) && <p className="ex">{ts(lang, "openLong")}</p>}
    <div className="actions">
      {quiz.state === "active" && <ShareToggle lang={lang} quizId={quiz.id} title={quiz.title} />}
      {quiz.state === "active" && <QuizActionButton lang={lang} quizId={quiz.id} kind="end" label={ts(lang, "end")} confirmKey="confirmEnd" variant="danger" />}
      {quiz.state === "upcoming" && <QuizActionButton lang={lang} quizId={quiz.id} kind="start" label={ts(lang, "startNow")} confirmKey="confirmStart" variant="primary" />}
      {draft && <QuizActionButton lang={lang} quizId={quiz.id} kind="publish" label={ts(lang, "publishNow")} confirmKey="confirmPublishNow" variant="primary" />}
      {draft && <Link href={`/teacher/quizzes/${quiz.id}/review`} className="btn btn-sm btn-outline">{ts(lang, "edit")}</Link>}
      {!draft && <Link href={`/teacher/quizzes/${quiz.id}`} className="btn btn-sm btn-outline">{ts(lang, "results")}</Link>}
      <QuizActionButton lang={lang} quizId={quiz.id} kind="copy" label={ts(lang, draft ? "copy" : "releaseAgain")} />
      <QuizActionButton lang={lang} quizId={quiz.id} kind="delete" label={ts(lang, "del")} confirmKey="confirmDelete" variant="danger" />
    </div>
  </article>;
}

function Section({ k, lang, quizzes, now }: { k: "today" | "scheduled" | "past" | "drafts"; lang: Lang; quizzes: StaffQuiz[]; now: Date }) {
  if (quizzes.length === 0) return null;
  return <section className="flex flex-col gap-2.5" aria-label={ts(lang, k)}>
    <h2 className="sh"><SBi lang={lang} k={k} /></h2>
    {quizzes.map((quiz) => <Row key={quiz.id} quiz={quiz} lang={lang} now={now} />)}
  </section>;
}

async function TeacherHomeContent({ searchParams }: { searchParams: Promise<{ error?: string; access?: string }> }) {
  await connection();
  const [staff, lang, params] = await Promise.all([requireStaff(), getLang(), searchParams]);
  const result = await staffFetch<{ data: StaffQuiz[] }>(staff.token, "/quizzes?page_size=100");
  const quizzes = result.ok ? result.data.data : [];
  const now = new Date();
  const by = (state: string) => quizzes.filter((quiz) => quiz.state === state);
  const first = staff.name.split(" ")[0] ?? staff.name;
  return <>
    <div><h1 className="text-[2rem] leading-tight">{ts(lang, "greeting")}, {first} जी</h1></div>
    
    <Link href="/teacher/quizzes/new" className="btn"><SparkleIcon size={24} /><span><SBi lang={lang} k="newQuiz" /></span></Link>
    {(params.error || params.access === "denied" || !result.ok) && <p className="err" role="alert">{!result.ok && result.status === 0 ? ts(lang, "apiDown") : ts(lang, "actionFailed")}</p>}
    <Section k="today" lang={lang} quizzes={by("active")} now={now} />
    {by("active").length === 0 && result.ok && <div className="card"><p className="font-semibold"><SBi lang={lang} k="nothingToday" /></p></div>}
    <Section k="scheduled" lang={lang} quizzes={by("upcoming")} now={now} />
    <Section k="past" lang={lang} quizzes={by("past")} now={now} />
    <Section k="drafts" lang={lang} quizzes={by("draft")} now={now} />
  </>;
}

export default function TeacherHome(props: { searchParams: Promise<{ error?: string; access?: string }> }) {
  return <Suspense fallback={<TeacherContentLoading label="your workspace" />}><TeacherHomeContent {...props} /></Suspense>;
}
