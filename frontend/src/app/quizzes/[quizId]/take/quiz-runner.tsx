"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { submitAnswers } from "@/app/actions";
import { Bi } from "@/components/bi";
import { CheckIcon, ChevronLeft, ChevronRight, ClockIcon } from "@/components/icons";
import type { Lang } from "@/lib/i18n/config";
import { t } from "@/lib/i18n/dict";

type RunnerQuestion = { id: string; text: string; options: { id: string; key: string; text: string }[] };
type Props = { lang: Lang; quizId: string; title: string; endsAt: string | null; participant: string; questions: RunnerQuestion[] };
type Stage = { kind: "question"; index: number } | { kind: "review" } | { kind: "confirm" };
type Saved = { answers: Record<string, string>; index: number };

const noopSubscribe = () => () => {};
const LETTERS = ["क", "ख", "ग", "घ", "ङ", "च"];

function storageKey(quizId: string) { return `quiz-answers:${quizId}`; }

function load(quizId: string, questions: RunnerQuestion[]): Saved {
  try {
    const raw = sessionStorage.getItem(storageKey(quizId));
    if (raw) {
      const saved = JSON.parse(raw) as Saved;
      const valid = new Set(questions.flatMap((q) => q.options.map((o) => o.id)));
      const answers = Object.fromEntries(Object.entries(saved.answers ?? {}).filter(([, id]) => valid.has(id)));
      return { answers, index: Math.min(Math.max(0, Number(saved.index) || 0), questions.length - 1) };
    }
  } catch { /* unreadable storage: start fresh */ }
  return { answers: {}, index: 0 };
}

function persist(quizId: string, saved: Saved) {
  try { sessionStorage.setItem(storageKey(quizId), JSON.stringify(saved)); } catch { /* storage full or disabled */ }
}

/** Seconds since epoch, re-read every second. null on the server so markup matches before hydration. */
function useNowSeconds(enabled: boolean): number | null {
  return useSyncExternalStore(
    (notify) => { if (!enabled) return () => {}; const id = setInterval(notify, 1000); return () => clearInterval(id); },
    () => (enabled ? Math.floor(Date.now() / 1000) : null),
    () => null,
  );
}

function clock(totalSeconds: number) {
  const s = Math.max(0, totalSeconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}

export function QuizRunner(props: Props) {
  // Answers live in sessionStorage, which only exists in the browser: render the runner after mount.
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);
  if (!mounted) return <p className="card muted" role="status">{t(props.lang, "take.loading")}</p>;
  return <Runner {...props} />;
}

function Runner({ lang, quizId, title, endsAt, participant, questions }: Props) {
  const router = useRouter();
  const [initial] = useState(() => load(quizId, questions));
  const [answers, setAnswers] = useState(initial.answers);
  const [stage, setStage] = useState<Stage>({ kind: "question", index: initial.index });
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const heading = useRef<HTMLHeadingElement>(null);
  const autoSubmitted = useRef(false);

  const endMs = endsAt ? new Date(endsAt).getTime() : null;
  const nowSec = useNowSeconds(endMs !== null);
  const remaining = endMs !== null && nowSec !== null ? Math.round(endMs / 1000) - nowSec : null;
  const total = questions.length;
  const answeredCount = questions.filter((q) => answers[q.id]).length;
  const unanswered = questions.map((q, i) => ({ q, i })).filter(({ q }) => !answers[q.id]);

  const stageKey = stage.kind === "question" ? `q${stage.index}` : stage.kind;
  useEffect(() => { heading.current?.focus(); }, [stageKey]);

  function go(next: Stage) {
    setError(null);
    setStage(next);
    if (next.kind === "question") persist(quizId, { answers, index: next.index });
    window.scrollTo({ top: 0 });
  }

  function choose(questionId: string, optionId: string, index: number) {
    const next = { ...answers, [questionId]: optionId };
    setAnswers(next);
    persist(quizId, { answers: next, index });
  }

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await submitAnswers(quizId, questions.map((q) => ({ question_id: q.id, option_id: answers[q.id] ?? null })));
      if (result.ok) {
        try { sessionStorage.removeItem(storageKey(quizId)); } catch { /* ignore */ }
        router.push(`/quizzes/${quizId}/result/${result.attemptId}`);
      } else if (result.reason === "session") {
        router.push(`/quizzes/${quizId}`);
      } else {
        setError(t(lang, result.reason === "closed" ? "take.errorClosed" : result.reason === "done" ? "take.errorDone" : "take.errorSubmit"));
      }
    });
  }

  // When the countdown reaches zero, try once to submit what has been answered.
  const timeUp = remaining !== null && remaining <= 0;
  useEffect(() => {
    if (timeUp && !autoSubmitted.current) { autoSubmitted.current = true; submit(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeUp]);

  const warning = remaining === null ? "" : remaining <= 0 ? t(lang, "take.timeUp") : remaining <= 60 ? t(lang, "take.warn1") : remaining <= 300 ? t(lang, "take.warn5") : "";
  const timer = remaining !== null && <div className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-base font-bold ${remaining <= 300 ? "bg-[#FDECEA] text-jred" : "bg-[#E7F5EC] text-[#11602F]"}`}>
    <ClockIcon size={22} /><span>{clock(remaining)} <span className="text-base font-semibold">{lang === "hi" ? "शेष" : t(lang, "take.remaining")}</span></span>
  </div>;
  const live = <p className={warning ? "err" : "sr-only"} role="status" aria-live="polite">{warning}{timeUp ? ` ${t(lang, "take.timeUpHint")}` : ""}</p>;
  const errorBox = error && <p className="err" role="alert">{error}</p>;

  if (stage.kind === "question") {
    const question = questions[stage.index];
    const last = stage.index === total - 1;
    return <>
      <div>
        <div className="flex items-center justify-between gap-2">
          <h1 ref={heading} tabIndex={-1} className="!text-xl outline-none">
            <span className="bi-hi">{t(lang, "take.question")} {stage.index + 1} / {total}</span>
            {lang === "hi" && <span className="bi-en">Question {stage.index + 1} of {total}</span>}
          </h1>
          {timer}
        </div>
        <div className="bar mt-2.5" role="progressbar" aria-valuenow={stage.index + 1} aria-valuemin={1} aria-valuemax={total} aria-label={`${stage.index + 1} / ${total}`}><i style={{ width: `${((stage.index + 1) / total) * 100}%` }} /></div>
      </div>
      {live}
      <p className="m-0 text-[1.625rem] font-bold leading-snug text-maroon [font-family:var(--font-heading)]" id="question-text">{question.text}</p>
      <div className="flex flex-col gap-3" role="group" aria-labelledby="question-text">
        {question.options.map((option, i) => {
          const selected = answers[question.id] === option.id;
          return <button key={option.id} type="button" className="opt" aria-pressed={selected} onClick={() => choose(question.id, option.id, stage.index)}>
            <span className="ltr" aria-hidden="true">{lang === "hi" ? (LETTERS[i] ?? option.key) : option.key}</span>
            <span className="flex-1">{option.text}</span>
            {selected && <span className="inline-grid size-8 shrink-0 place-items-center rounded-full bg-[linear-gradient(135deg,#C2410C,#BE123C)] text-white"><CheckIcon size={20} /></span>}
          </button>;
        })}
      </div>
      {errorBox}
      <div className="flex gap-3">
        {stage.index > 0 ? <button type="button" className="btn btn-outline !w-[8.5rem] !min-w-0 shrink-0" onClick={() => go({ kind: "question", index: stage.index - 1 })}><ChevronLeft size={22} /><span><Bi lang={lang} k="nav.back" /></span></button> : null}
        <button type="button" className="btn flex-1" onClick={() => go(last ? { kind: "review" } : { kind: "question", index: stage.index + 1 })}><span>{last ? <Bi lang={lang} k="take.review" /> : <Bi lang={lang} k="nav.next" />}</span><ChevronRight size={24} /></button>
      </div>
      <p className="muted text-center">{t(lang, "take.takingAs")}: {participant}</p>
    </>;
  }

  if (stage.kind === "review") {
    return <>
      <div className="flex items-start justify-between gap-2">
        <div><h1 ref={heading} tabIndex={-1} className="text-[1.75rem] outline-none"><Bi lang={lang} k="take.reviewTitle" /></h1><p className="muted mt-1">{t(lang, "take.reviewHint")} {answeredCount} / {total}</p></div>
        {timer}
      </div>
      {live}
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {questions.map((q, i) => {
          const done = Boolean(answers[q.id]);
          return <li key={q.id}><button type="button" onClick={() => go({ kind: "question", index: i })} className={`row w-full cursor-pointer text-left ${done ? "" : "!border-jred !border-2"}`} style={{ minHeight: "3.5rem" }}>
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#FDEBDD] font-bold text-maroon">{i + 1}</span>
            <span className="min-w-0 flex-1 truncate">{q.text}</span>
            <span className={`flex shrink-0 items-center gap-1 whitespace-nowrap text-base ${done ? "ok" : "bad"}`}>{done ? <CheckIcon size={20} /> : null}{done ? t(lang, "take.answered") : t(lang, "take.unanswered")}</span>
          </button></li>;
        })}
      </ul>
      {errorBox}
      <button type="button" className="btn btn-green" onClick={() => go({ kind: "confirm" })}><CheckIcon size={24} /><span><Bi lang={lang} k="take.submit" /></span></button>
      <button type="button" className="btn btn-outline" onClick={() => go({ kind: "question", index: total - 1 })}><ChevronLeft size={22} /><span><Bi lang={lang} k="nav.back" /></span></button>
    </>;
  }

  return <>
    <div className="card card-cream flex flex-col gap-3">
      <h1 ref={heading} tabIndex={-1} className="text-[1.625rem] leading-snug outline-none"><Bi lang={lang} k="take.confirmTitle" /></h1>
      <p className="m-0 font-semibold">{title}</p>
      <p className="m-0">{answeredCount} / {total} {t(lang, "take.answered")}{unanswered.length > 0 ? ` · ${t(lang, "take.confirmUnanswered")}: ${unanswered.map(({ i }) => i + 1).join(", ")}` : ""}</p>
      <p className="muted m-0">{t(lang, "take.confirmNote")}</p>
    </div>
    {live}
    {errorBox}
    <button type="button" className="btn btn-green" disabled={pending} onClick={submit}><CheckIcon size={24} /><span>{pending ? t(lang, "take.sending") : <Bi lang={lang} k="take.confirmYes" />}</span></button>
    <button type="button" className="btn btn-outline" disabled={pending} onClick={() => go({ kind: "review" })}><ChevronLeft size={22} /><span><Bi lang={lang} k="take.goBack" /></span></button>
  </>;
}
