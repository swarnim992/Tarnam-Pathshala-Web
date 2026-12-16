import { Suspense } from "react";
import Link from "next/link";
import { cookies } from "next/headers";
import { createGuestSession, switchParticipant } from "@/app/actions";
import { LoadingScreen } from "@/app/loading-screen";
import { Bi } from "@/components/bi";
import { CheckIcon, SparkleIcon, ChevronLeft, ChevronRight, ClockIcon, PencilIcon } from "@/components/icons";
import { HomeLink, ParticipantShell } from "@/components/participant-shell";
import { apiGet, type BoardRow, type PublicQuiz, type Question } from "@/lib/api";
import { formatDayTime } from "@/lib/format";
import { getLang, t, type Lang } from "@/lib/i18n";
import { formatDuration } from "@/lib/i18n/dict";
import { LeaderboardList } from "./leaderboard-list";

type Props = { params: Promise<{ quizId: string }>; searchParams: Promise<{ error?: string }> };

export default function PublicQuizPage(props: Props) {
  return <Suspense fallback={<LoadingScreen title="लोड हो रहा है…" description="कृपया प्रतीक्षा करें।" />}><PublicQuizContent {...props} /></Suspense>;
}

function PastQuestions({ questions, lang }: { questions: Question[]; lang: Lang }) {
  return <section className="flex flex-col gap-3" aria-labelledby="answers-heading">
    <h2 id="answers-heading" className="sh"><Bi lang={lang} k="quiz.answersTitle" /></h2>
    {questions.length === 0 ? <p className="card muted">{t(lang, "quiz.questionsUnavailable")}</p> : questions.map((question, index) => <article key={question.id} className="card flex flex-col gap-2.5">
      <span className="tag self-start">{t(lang, "take.question")} {index + 1}</span>
      <p className="m-0 text-[1.375rem] font-bold leading-snug text-ink [font-family:var(--font-heading)]">{question.question_text}</p>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {question.options.map((option) => <li key={option.id} className={`ans ${option.is_correct ? "ok" : ""}`}>
          {option.is_correct ? <CheckIcon size={24} /> : <span className="ltr !size-6 !text-sm">{option.key}</span>}
          <span>{option.text}{option.is_correct && <span className="bi-en !text-[#2E7D4F]">{t(lang, "quiz.correctAnswer")}</span>}</span>
        </li>)}
      </ul>
      {question.explanation && <div className="ex"><b className="inline-flex items-center gap-1.5 text-maroon"><SparkleIcon size={18} />{t(lang, "result.explanationLabel")} / Explanation</b><br />{question.explanation}</div>}
    </article>)}
  </section>;
}

async function PublicQuizContent({ params, searchParams }: Props) {
  const [{ quizId }, notices, cookieStore, lang] = await Promise.all([params, searchParams, cookies(), getLang()]);
  const token = cookieStore.get("student_session")?.value;
  const [quiz, board, profile, attempt] = await Promise.all([
    apiGet<PublicQuiz>(`/public/quizzes/${quizId}`),
    apiGet<{ data: BoardRow[] }>(`/public/quizzes/${quizId}/leaderboard`),
    token ? apiGet<{ data: { full_name: string } }>("/students/me", token) : Promise.resolve(null),
    token ? apiGet<{ id: string }>(`/public/quizzes/${quizId}/my-attempt`, token) : Promise.resolve(null),
  ]);
  const participant = profile?.data ?? null;
  const pastQuestions = quiz?.status === "past" ? await apiGet<Question[]>(`/public/quizzes/${quizId}/questions`) : null;
  const now = new Date();

  if (!quiz) return <ParticipantShell lang={lang}>
    <div className="card" role="alert"><h1 className="text-2xl"><Bi lang={lang} k="quiz.unavailable" /></h1><p className="muted mt-2">{t(lang, "quiz.unavailableHint")}</p></div>
    <HomeLink lang={lang} />
  </ParticipantShell>;

  const errorKey = notices.error === "name" ? "join.errorName" : notices.error === "mobile" ? "join.errorMobile" : notices.error ? "join.errorApi" : null;
  const active = quiz.status === "active";
  const name = participant?.full_name;
  const form = <div id="new" className="card flex flex-col gap-4">
    <form action={createGuestSession} className="flex flex-col gap-4">
      <input type="hidden" name="quiz_id" value={quizId} />
      <div><label className="field-label" htmlFor="nm"><Bi lang={lang} k="join.name" /></label><input id="nm" name="full_name" className="field" type="text" required maxLength={200} autoComplete="name" placeholder={t(lang, "join.namePlaceholder")} /></div>
      <div><label className="field-label" htmlFor="mb"><Bi lang={lang} k="join.mobile" /></label><input id="mb" name="mobile_number" className="field" type="tel" inputMode="numeric" required maxLength={16} autoComplete="tel-national" placeholder={t(lang, "join.mobilePlaceholder")} pattern="[\s+\-0-9]{10,16}" title={t(lang, "join.errorMobile")} aria-describedby={errorKey ? "join-error" : undefined} /></div>
      <div className="muted"><Bi lang={lang} k="join.noLogin" /></div>
      {errorKey && <p id="join-error" className="err" role="alert">{t(lang, errorKey)}</p>}
      <button className="btn"><span><Bi lang={lang} k="join.continue" /></span><ChevronRight size={24} /></button>
    </form>
  </div>;

  return <ParticipantShell lang={lang}>
    <section aria-labelledby="quiz-title" className="flex flex-col gap-2">
      <span className="tag self-start">{quiz.classroom_name ?? t(lang, "quiz.publicClass")}</span>
      <h1 id="quiz-title" className="text-[1.75rem] leading-snug">{quiz.title}</h1>
      <div className="muted flex flex-wrap gap-x-4 gap-y-1">
        <span className="inline-flex items-center gap-1.5"><PencilIcon size={20} />{quiz.question_count} {t(lang, "quiz.count")}{quiz.duration_minutes ? ` · ${formatDuration(lang, quiz.duration_minutes)}` : ""}</span>
        {quiz.ends_at && active && <span className="inline-flex items-center gap-1.5"><ClockIcon size={20} />{formatDayTime(quiz.ends_at, now, lang)}</span>}
      </div>
    </section>
    
    {active && (attempt ? <div className="card card-cream flex flex-col gap-3">
      <h2 className="text-2xl"><Bi lang={lang} k="quiz.alreadyDone" /></h2>
      <Link href={`/quizzes/${quizId}/result/${attempt.id}`} className="btn"><span><Bi lang={lang} k="quiz.seeResult" /></span><ChevronRight size={24} /></Link>
      <form action={switchParticipant}><input type="hidden" name="quiz_id" value={quizId} /><button className="btn btn-outline"><span><Bi lang={lang} k="join.someoneElse" /></span></button></form>
    </div> : name ? <>
      <div className="card card-cream flex flex-col gap-3">
        <h2 className="text-2xl leading-snug">{lang === "hi" ? `${t(lang, "join.areYou")} ${name} ${t(lang, "join.areYouSuffix")}` : `${t(lang, "join.areYou")} ${name}${t(lang, "join.areYouSuffix")}`}</h2>
        {lang === "hi" && <div className="bi-en !mt-[-0.5rem]">{`${t("en", "join.continueAs")} ${name}?`}</div>}
        <Link href={`/quizzes/${quizId}/take`} className="btn"><CheckIcon size={24} /><span><Bi lang={lang} k="join.yes" /></span></Link>
        <form action={switchParticipant}><input type="hidden" name="quiz_id" value={quizId} /><button className="btn btn-outline"><span><Bi lang={lang} k="join.someoneElse" /></span></button></form>
      </div>
    </> : form)}
    {!active && <p className="card muted !text-lg">{quiz.status === "upcoming" ? t(lang, "quiz.opensLater") : t(lang, "quiz.closed")}</p>}

    {quiz.status === "past" && pastQuestions !== undefined && <PastQuestions questions={pastQuestions ?? []} lang={lang} />}
    <LeaderboardList rows={board?.data ?? []} lang={lang} me={name} />
    <Link href="/" className="btn btn-outline !min-h-14"><ChevronLeft size={22} /><span><Bi lang={lang} k="nav.home" /></span></Link>
  </ParticipantShell>;
}
