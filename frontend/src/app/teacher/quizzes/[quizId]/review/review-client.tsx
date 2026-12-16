"use client";

import { useState } from "react";
import Link from "next/link";
import { generateOneMore, removeQuestion, saveQuestion, type QuestionsResult } from "@/app/teacher/actions";
import { StepBar } from "@/components/step-bar";
import { CheckIcon, SparkleIcon } from "@/components/icons";
import { ts } from "@/lib/i18n/staff";
import type { Lang } from "@/lib/i18n/config";
import type { StaffQuestion } from "@/lib/staff";

const LETTERS_HI = ["क.", "ख.", "ग.", "घ."];
const LETTERS_EN = ["A.", "B.", "C.", "D."];

function QuestionForm({ lang, initial, onSave, onCancel, busy }: {
  lang: Lang;
  initial?: StaffQuestion;
  onSave: (input: { question_text: string; explanation: string; options: string[]; correct: number }) => void;
  onCancel: () => void;
  busy: boolean;
}) {
  const [text, setText] = useState(initial?.question_text ?? "");
  const [explanation, setExplanation] = useState(initial?.explanation ?? "");
  const [options, setOptions] = useState(["A", "B", "C", "D"].map((key) => initial?.options.find((option) => option.key === key)?.text ?? ""));
  const [correct, setCorrect] = useState(Math.max(0, initial?.options.findIndex((option) => option.is_correct) ?? 0));
  const letters = lang === "hi" ? LETTERS_HI : LETTERS_EN;
  return <form className="flex flex-col gap-3" onSubmit={(event) => { event.preventDefault(); onSave({ question_text: text, explanation, options, correct }); }}>
    <label className="field-label">{ts(lang, "question")}<textarea className="field-area !min-h-24" value={text} onChange={(event) => setText(event.target.value)} required maxLength={3000} /></label>
    <fieldset className="flex flex-col gap-2"><legend className="field-label">{ts(lang, "pickCorrect")}</legend>
      {options.map((value, index) => <div key={index} className="flex items-center gap-2.5">
        <input type="radio" name="correct" className="size-7 shrink-0 accent-[#BE123C]" checked={correct === index} onChange={() => setCorrect(index)} aria-label={`${ts(lang, "pickCorrect")} ${letters[index]}`} />
        <span className="font-bold">{letters[index]}</span>
        <input className="field field-sm" value={value} required maxLength={1000} aria-label={`${ts(lang, "option")} ${letters[index]}`} onChange={(event) => setOptions(options.map((option, i) => i === index ? event.target.value : option))} />
      </div>)}
    </fieldset>
    <label className="field-label">{ts(lang, "explanation")}<textarea className="field-area !min-h-20" value={explanation} onChange={(event) => setExplanation(event.target.value)} /></label>
    <div className="actions">
      <button type="submit" className="btn btn-sm" disabled={busy}>{busy ? "…" : ts(lang, "save")}</button>
      <button type="button" className="btn btn-sm btn-outline" onClick={onCancel}>{ts(lang, "cancel")}</button>
    </div>
  </form>;
}

export function ReviewClient({ lang, quizId, initialQuestions }: { lang: Lang; quizId: string; initialQuestions: StaffQuestion[] }) {
  const [questions, setQuestions] = useState(initialQuestions);
  const [editing, setEditing] = useState<string | null>(null); // question id, or "new"
  const [kept, setKept] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const letters = lang === "hi" ? LETTERS_HI : LETTERS_EN;

  async function run(label: string, job: () => Promise<QuestionsResult>, after?: () => void) {
    setBusy(label);
    setError("");
    const result = await job();
    setBusy(null);
    if (result.ok) { setQuestions(result.questions); after?.(); } else setError(result.error);
  }

  return <>
    <StepBar label={ts(lang, "step2")} step={2} />
    <div><h1 className="text-[1.75rem]">{questions.length} {ts(lang, "questionsReady")}</h1><p className="muted mt-1">{ts(lang, "reviewHint")}</p></div>
    {questions.some((q) => q.source_id) && <span className="ai-chip self-start"><SparkleIcon size={16} />{ts(lang, "aiMadeQs")}</span>}
    {error && <p className="err" role="alert">{error}</p>}
    {questions.length === 0 && <p className="card">{ts(lang, "noQuestions")}</p>}
    {questions.map((question, index) => <article key={question.id} className={`card ${editing === question.id ? "ai-q" : ""}`} aria-label={`${ts(lang, "question")} ${index + 1}`}>
      <div className="mb-2 flex items-center justify-between gap-2"><h2 className="step-label !text-base">{ts(lang, "question")} {index + 1}</h2>{question.source_id && <span className="ai-chip"><SparkleIcon size={16} />{ts(lang, "aiMade")}</span>}</div>
      {editing === question.id
        ? <QuestionForm lang={lang} initial={question} busy={busy === "save"} onCancel={() => setEditing(null)} onSave={(input) => void run("save", () => saveQuestion(quizId, question.id, input), () => setEditing(null))} />
        : <>
          <p className="mb-3 text-[1.25rem] font-bold leading-snug text-ink [font-family:var(--font-heading)]">{question.question_text}</p>
          <div className="flex flex-col gap-2">{question.options.map((option, i) => <div key={option.id} className={`opt-row items-center rounded-xl border px-3 py-2 ${option.is_correct ? "correct border-[#9AD3B0] bg-[#E7F5EC]" : "border-[#F1E6D8] bg-white"}`}><span className="w-8 shrink-0 font-bold">{letters[i]}</span><span className="flex-1">{option.text}</span>{option.is_correct && <span aria-label="✓"><CheckIcon size={22} /></span>}</div>)}</div>
          {confirming === question.id
            ? <div className="actions mt-2" role="alertdialog" aria-label={ts(lang, "del")}>
              <span className="font-semibold">{ts(lang, "sure")}</span>
              <button type="button" className="btn btn-sm btn-danger-solid" disabled={busy !== null} onClick={() => void run("del", () => removeQuestion(quizId, question.id), () => setConfirming(null))}>{ts(lang, "yes")}</button>
              <button type="button" className="btn btn-sm btn-outline" onClick={() => setConfirming(null)}>{ts(lang, "no")}</button>
            </div>
            : <div className="actions mt-2">
              <button type="button" className={`btn btn-sm ${kept.has(question.id) ? "btn-green" : ""}`} aria-pressed={kept.has(question.id)} onClick={() => setKept(new Set(kept).add(question.id))}>{kept.has(question.id) ? `✓ ${ts(lang, "kept")}` : ts(lang, "keep")}</button>
              <button type="button" className="btn btn-sm btn-outline" onClick={() => { setEditing(question.id); setConfirming(null); }}>{ts(lang, "edit")}</button>
              <button type="button" className="btn btn-sm btn-danger" onClick={() => setConfirming(question.id)}>{ts(lang, "del")}</button>
            </div>}
        </>}
    </article>)}
    {editing === "new" && <article className="card"><h2 className="mb-2 text-xl">{ts(lang, "addOwnEn")}</h2>
      <QuestionForm lang={lang} busy={busy === "save"} onCancel={() => setEditing(null)} onSave={(input) => void run("save", () => saveQuestion(quizId, null, input), () => setEditing(null))} />
    </article>}
    <div className="actions">
      <button type="button" className="btn btn-sm btn-outline" disabled={busy !== null} onClick={() => void run("more", () => generateOneMore(quizId))}>{busy === "more" ? <><span className="spin" aria-hidden="true" /> {ts(lang, "generating")}</> : ts(lang, "oneMore")}</button>
      <button type="button" className="btn btn-sm btn-outline" disabled={busy !== null} onClick={() => setEditing("new")}>{ts(lang, "addOwn")}</button>
    </div>
    {questions.length === 0 ? <p className="muted">{ts(lang, "needQuestion")}</p> : <Link href={`/teacher/quizzes/${quizId}/publish`} className="btn">{ts(lang, "next")}</Link>}
  </>;
}
