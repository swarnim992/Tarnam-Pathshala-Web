import { Suspense } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { switchParticipant } from "@/app/actions";
import { LoadingScreen } from "@/app/loading-screen";
import { Bi } from "@/components/bi";
import { BookIcon, ChatIcon, CheckIcon, CrossIcon, LockIcon, SparkleIcon, TrophyIcon } from "@/components/icons";
import { ScoreRing } from "@/components/score-ring";
import { HomeLink, ParticipantShell } from "@/components/participant-shell";
import { apiGet, type AttemptResult, type BoardRow, type PublicQuiz } from "@/lib/api";
import { formatDayTime } from "@/lib/format";
import { getLang, t } from "@/lib/i18n";
import { siteUrl } from "@/lib/site-url";
import { LeaderboardList } from "../../leaderboard-list";

type Props = { params: Promise<{ quizId: string; attemptId: string }> };

export default function AttemptResultPage(props: Props) {
  return <Suspense fallback={<LoadingScreen title="परिणाम तैयार हो रहा है…" description="कृपया प्रतीक्षा करें।" />}><Content {...props} /></Suspense>;
}

async function Content({ params }: Props) {
  const [{ quizId, attemptId }, lang, cookieStore, requestHeaders] = await Promise.all([params, getLang(), cookies(), headers()]);
  const token = cookieStore.get("student_session")?.value;
  if (!token) redirect(`/quizzes/${quizId}`);
  const [result, quiz, board] = await Promise.all([
    apiGet<AttemptResult>(`/public/attempts/${attemptId}`, token),
    apiGet<PublicQuiz>(`/public/quizzes/${quizId}`),
    apiGet<{ data: BoardRow[] }>(`/public/quizzes/${quizId}/leaderboard`),
  ]);
  if (!result || result.quiz_id !== quizId) return <ParticipantShell lang={lang}>
    <div className="card" role="alert"><h1 className="text-2xl"><Bi lang={lang} k="result.unavailable" /></h1><p className="muted mt-2">{t(lang, "quiz.unavailableHint")}</p></div>
    <HomeLink lang={lang} />
  </ParticipantShell>;

  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "localhost:3000";
  const proto = requestHeaders.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const quizUrl = `${siteUrl() || `${proto}://${host}`}/quizzes/${quizId}`;
  const shareHref = `https://wa.me/?text=${encodeURIComponent(`${t(lang, "result.shareText")}\n${quiz?.title ?? ""}\n${quizUrl}`)}`;
  const now = new Date();

  return <ParticipantShell lang={lang}>
    <h1 className="sr-only" role="status">{t(lang, "result.submitted")}</h1>
    <section className="gb" aria-label={t(lang, "result.score")}><div className="card flex flex-col items-center gap-3 text-center">
      <div className="muted"><Bi lang={lang} k="result.score" /></div>
      <ScoreRing score={result.score} total={result.question_count} label={`${t(lang, "result.score")}: ${result.score} / ${result.question_count}`} />
      {result.rank !== null && <div className="inline-flex items-center gap-2 rounded-full bg-[#FBEFC9] px-4 py-1.5 text-xl font-bold text-ink"><TrophyIcon size={22} />{t(lang, "result.rank")}: {result.rank}</div>}
      <p className="m-0 text-[1.75rem] font-bold text-maroon [font-family:var(--font-heading)]" aria-hidden="true">{t(lang, "result.submitted")}</p>
      <div className="text-xl text-maroon"><Bi lang={lang} k="result.well" /></div>
    </div></section>

    {result.answers_released && result.review ? <section className="flex flex-col gap-3" aria-labelledby="review-heading">
      <h2 id="review-heading" className="sh"><BookIcon size={28} /><span><Bi lang={lang} k="result.reviewTitle" /></span></h2>
      {result.review.map((q, index) => {
        const picked = q.options.find((o) => o.selected);
        const correct = q.options.find((o) => o.is_correct);
        return <article key={q.id} className="card flex flex-col gap-2.5">
          <span className="tag self-start">{t(lang, "result.question")} {index + 1}</span>
          <p className="m-0 text-[1.375rem] font-bold leading-snug text-ink [font-family:var(--font-heading)]">{q.question_text}</p>
          <div className={`ans rounded-2xl px-3 py-2 ${q.is_correct ? "ok bg-[#E7F5EC]" : "bad bg-[#FDECEA]"}`}>{q.is_correct ? <CheckIcon size={24} /> : <CrossIcon size={24} />}<div>{t(lang, "result.yourAnswerIs")}: {picked ? picked.text : t(lang, "result.noAnswer")}</div></div>
          {!q.is_correct && correct && <div className="ans ok rounded-2xl bg-[#E7F5EC] px-3 py-2"><CheckIcon size={24} /><div>{t(lang, "result.correctAnswerIs")}: {correct.text}</div></div>}
          {q.explanation && <div className="ex"><b className="inline-flex items-center gap-1.5 text-maroon"><SparkleIcon size={18} />{t(lang, "result.explanationLabel")} / Explanation</b><br />{q.explanation}</div>}
        </article>;
      })}
    </section> : <div className="card flex items-start gap-3">
      <span className="text-maroon"><LockIcon size={28} /></span>
      <div className="text-[1.1875rem] leading-snug"><b>{t(lang, "result.hiddenTitle")}</b><br />{quiz?.ends_at ? (lang === "hi" ? `${t(lang, "result.hiddenAfter")} ${formatDayTime(quiz.ends_at, now, lang)} के बाद` : `${t(lang, "result.hiddenAfter")} after ${formatDayTime(quiz.ends_at, now, lang)}`) : `${t(lang, "result.hiddenAfter")} ${t(lang, "result.hiddenAfterClose")}`}</div>
    </div>}

    <a href={shareHref} target="_blank" rel="noopener noreferrer" className="btn btn-green"><ChatIcon size={26} /><span><Bi lang={lang} k="result.share" /></span></a>
    <LeaderboardList rows={board?.data ?? []} lang={lang} me={result.full_name} limit={10} />
    <form action={switchParticipant}><input type="hidden" name="quiz_id" value={quizId} /><button className="btn btn-outline"><span><Bi lang={lang} k="result.someoneElse" /></span></button></form>
    <HomeLink lang={lang} />
  </ParticipantShell>;
}
