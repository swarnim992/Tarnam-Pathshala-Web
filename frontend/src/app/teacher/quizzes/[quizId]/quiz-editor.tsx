"use client";

import Link from "next/link";
import { useRef, useState, type PointerEvent } from "react";
import { useActionState } from "react";
import { deleteQuestionDraft, deleteTextSource, endQuiz, startQuizNow, updateQuizDetails, extractSourceText, generateQuestionsDraft, publishQuiz, saveQuestionDraft, saveTextSource, type ActionState, type TextExtractionState } from "@/app/actions";
import { ActionSubmitButton } from "@/app/action-submit-button";

export type EditorQuiz = { id: string; title: string; description: string | null; language: string; chapter: string | null; status: string; version: number; current_version_id: string | null; starts_at: string | null; ended_at: string | null; state?: string; classroom_id?: string | null; classroom_name?: string | null; duration_minutes?: number | null; ends_at?: string | null };
export type EditorOption = { id: string; key: string; text: string; is_correct: boolean };
export type EditorQuestion = { id: string; position: number; source_id: string | null; question_text: string; explanation: string | null; options: EditorOption[] };
export type EditorSource = { id: string; quiz_id: string; source_type: string; label: string; extracted_text: string; character_count: number; created_at: string };

export function QuizEditor({ quiz, questions, sources, classrooms, notice }: { quiz: EditorQuiz; questions: EditorQuestion[]; sources: EditorSource[]; classrooms: { id: string; name: string }[]; notice?: string }) {
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [sourceText, setSourceText] = useState("");
  return (
    <>
        <div className="editor-heading"><div><div className="eyebrow"><span className="eyebrow-dot" /> {quiz.status === "draft" ? "QUIZ DRAFT" : quiz.status === "completed" ? "PAST QUIZ" : "PUBLISHED QUIZ"}</div><h1>{quiz.title}</h1><p>{quiz.classroom_name ?? "सभी के लिए / Public"} · {quiz.chapter ? `${quiz.chapter} · ` : ""}{quiz.language === "hi" ? "Hindi" : "English"}{quiz.duration_minutes ? ` · ${quiz.duration_minutes} min` : ""}<span className="editor-separator">·</span><span className={`status-pill ${quiz.status === "published" ? "published" : quiz.status === "completed" ? "completed" : "draft"}`}><i />{quiz.status}</span></p></div><div className="flex flex-col items-end gap-2"><span className="editor-version">{quiz.status === "draft" ? `Draft v${quiz.version}` : "Immutable version"}</span>{quiz.status === "draft" && <form action={publishQuiz} onSubmit={(event) => { if (!window.confirm("Publish this quiz? This version will be immutable.")) event.preventDefault(); }}><input type="hidden" name="quiz_id" value={quiz.id} /><input type="hidden" name="quiz_version" value={quiz.version} /><ActionSubmitButton className="primary-button" pendingLabel="Publishing…" disabled={questions.length === 0 || sources.length === 0 || questions.some((question) => !question.source_id)}>Publish quiz</ActionSubmitButton></form>}{quiz.status === "published" && quiz.state === "upcoming" && <form action={startQuizNow} onSubmit={(event) => { if (!window.confirm("Open this quiz to participants now?")) event.preventDefault(); }}><input type="hidden" name="quiz_id" value={quiz.id} /><ActionSubmitButton className="primary-button" pendingLabel="Starting…">Start now</ActionSubmitButton></form>}{quiz.status === "published" && quiz.state !== "upcoming" && quiz.state !== "past" && <form action={endQuiz} onSubmit={(event) => { if (!window.confirm("Close this quiz to new attempts? The leaderboard will remain public.")) event.preventDefault(); }}><input type="hidden" name="quiz_id" value={quiz.id} /><ActionSubmitButton className="danger-button" pendingLabel="Ending quiz…">End quiz</ActionSubmitButton></form>}{quiz.status !== "draft" && <Link className="secondary-button" href={`/quizzes/${quiz.id}`}>View public quiz →</Link>}</div></div>
        {notice && <p className="editor-notice" role="status">{notice}</p>}
        {quiz.status === "draft" && <section className="editor-section"><div className="editor-section-head"><div><div className="section-kicker">QUIZ DETAILS</div><h2>Class and timing</h2></div></div>
          <form action={updateQuizDetails} className="question-form"><input type="hidden" name="quiz_id" value={quiz.id} /><input type="hidden" name="quiz_version" value={quiz.version} />
            <label>Class<select name="classroom_id" defaultValue={quiz.classroom_id ?? ""}><option value="">सभी के लिए / Public</option>{classrooms.map((classroom) => <option key={classroom.id} value={classroom.id}>{classroom.name}</option>)}</select></label>
            <label>Schedule for <span className="optional">Optional · India time</span><input name="starts_at" type="datetime-local" defaultValue={quiz.starts_at ? new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata", dateStyle: "short", timeStyle: "short" }).format(new Date(quiz.starts_at)).replace(" ", "T") : ""} /></label>
            <label>Duration in minutes <span className="optional">Optional · leave empty to end it yourself</span><input name="duration_minutes" type="number" min={1} max={20160} step={1} defaultValue={quiz.duration_minutes ?? ""} /></label>
            <div className="form-actions"><ActionSubmitButton className="secondary-button" pendingLabel="Saving…">Save details</ActionSubmitButton></div>
          </form></section>}
        <section className="editor-section"><div className="editor-section-head"><div><div className="section-kicker">SOURCE MATERIAL</div><h2>{sources.length} {sources.length === 1 ? "source" : "sources"}</h2></div></div><p className="editor-hint">Paste the approved chapter or lesson text that grounds this quiz. Source text is stored privately and is not treated as instructions.</p>
          {sources.length > 0 && <div className="editor-question-list">{sources.map((source) => <details className="editor-question-card" key={source.id}><summary className="cursor-pointer font-semibold">{source.label}<span className="ml-2 text-xs font-normal text-[#838b85]">{source.character_count.toLocaleString()} characters</span></summary><pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-[#f8faf7] p-3 text-xs leading-relaxed text-[#59655d]">{source.extracted_text}</pre>{quiz.status === "draft" && <form action={deleteTextSource} className="mt-3" onSubmit={(event) => { if (!window.confirm(`Remove source “${source.label}”?`)) event.preventDefault(); }}><input type="hidden" name="quiz_id" value={quiz.id} /><input type="hidden" name="source_id" value={source.id} /><input type="hidden" name="quiz_version" value={quiz.version} /><ActionSubmitButton className="danger-button" pendingLabel="Removing source…">Remove source</ActionSubmitButton></form>}</details>)}</div>}
          {quiz.status === "draft" ? <form action={saveTextSource} className="question-form"><input type="hidden" name="quiz_id" value={quiz.id} /><input type="hidden" name="quiz_version" value={quiz.version} /><label>Source label<input name="label" required maxLength={200} placeholder="e.g. Chapter 2 — Ahimsa" /></label><label>Source text<textarea name="text" rows={7} required maxLength={100000} value={sourceText} onChange={(event) => setSourceText(event.target.value)} placeholder="Paste the relevant approved text here, or scan a textbook photo…" /></label><TextbookScanner onText={(text) => setSourceText((current) => current ? `${current.trimEnd()}\n\n${text}` : text)} /><div className="form-actions"><ActionSubmitButton className="primary-button" pendingLabel="Saving source…">Save source text</ActionSubmitButton></div></form> : <p className="editor-hint">Published source material is locked with this quiz version.</p>}
        </section>
        <section className="editor-section"><div className="editor-section-head"><div><div className="section-kicker">QUESTION BANK</div><h2>{questions.length} {questions.length === 1 ? "question" : "questions"}</h2></div>{quiz.status === "draft" && (sources.length > 0 ? <button className="primary-button" type="button" onClick={() => { setEditing(null); setAdding((value) => !value); }}>{adding ? "Cancel" : "+ Add question"}</button> : <span className="text-xs text-[#838b85]">Add a source before questions</span>)}</div>
          <p className="editor-hint">Add and review four-option MCQs. Your answer key stays private to teachers.</p>
          {quiz.status === "draft" && sources.length > 0 && <GenerateQuestionsForm quizId={quiz.id} quizVersion={quiz.version} sources={sources} />}
          {adding && quiz.status === "draft" && <QuestionForm quizId={quiz.id} quizVersion={quiz.version} sources={sources} onCancel={() => setAdding(false)} />}
          {questions.length === 0 && !adding && <div className="editor-empty"><span>?</span><strong>Start with your first question</strong><p>Write an MCQ, enter four answer choices, and mark the correct answer.</p></div>}
          <div className="editor-question-list">{questions.map((question) => <article className="editor-question-card" key={question.id}>
            {editing === question.id && quiz.status === "draft" ? <QuestionForm quizId={quiz.id} quizVersion={quiz.version} sources={sources} question={question} onCancel={() => setEditing(null)} /> : <>
              <div className="question-card-head"><span className="question-index">{String(question.position + 1).padStart(2, "0")}</span><div className="question-card-title"><h3>{question.question_text}</h3><span>{question.options.length} options · {sources.find((source) => source.id === question.source_id)?.label ?? "Source unavailable"}</span></div>{quiz.status === "draft" && <div className="question-card-actions"><button type="button" className="secondary-button compact-button" onClick={() => { setAdding(false); setEditing(question.id); }}>Edit</button><form action={deleteQuestionDraft} onSubmit={(event) => { if (!window.confirm("Remove this question from the draft?")) event.preventDefault(); }}><input type="hidden" name="quiz_id" value={quiz.id} /><input type="hidden" name="question_id" value={question.id} /><input type="hidden" name="quiz_version" value={quiz.version} /><ActionSubmitButton className="danger-button" pendingLabel="Removing…">Remove</ActionSubmitButton></form></div>}</div>
              <div className="question-preview-options">{question.options.map((option) => <div className={option.is_correct ? "preview-option correct" : "preview-option"} key={option.id}><span>{option.key}</span>{option.text}{option.is_correct && <small>Correct answer</small>}</div>)}</div>
              {question.explanation && <p className="question-explanation"><strong>Explanation:</strong> {question.explanation}</p>}
            </>}
          </article>)}</div>
        </section>
        <footer className="editor-footer"><span>Drafts save to your teacher account.</span><Link className="secondary-button" href="/teacher">Done for now</Link></footer>
    </>
  );
}

function TextbookScanner({ onText }: { onText: (text: string) => void }) {
  const [state, setState] = useState<TextExtractionState>({});
  const [pending, setPending] = useState(false);
  const [imageUrl, setImageUrl] = useState<string>();
  const imageRef = useRef<HTMLImageElement>(null);
  const [start, setStart] = useState<{ x: number; y: number }>();
  const [crop, setCrop] = useState<{ x: number; y: number; width: number; height: number }>({ x: 0, y: 0, width: 100, height: 100 });
  const point = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return { x: Math.max(0, Math.min(100, (event.clientX - box.left) / box.width * 100)), y: Math.max(0, Math.min(100, (event.clientY - box.top) / box.height * 100)) };
  };
  async function scan() {
    const image = imageRef.current;
    if (!image) return;
    const left = Math.round(crop.x / 100 * image.naturalWidth);
    const top = Math.round(crop.y / 100 * image.naturalHeight);
    const width = Math.round(crop.width / 100 * image.naturalWidth);
    const height = Math.round(crop.height / 100 * image.naturalHeight);
    if (width < 24 || height < 24) return;
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 2200 / Math.max(width, height));
    canvas.width = Math.round(width * scale); canvas.height = Math.round(height * scale);
    canvas.getContext("2d")?.drawImage(image, left, top, width, height, 0, 0, canvas.width, canvas.height);
    setPending(true);
    const formData = new FormData();
    formData.set("image_data_url", canvas.toDataURL("image/jpeg", 0.88));
    const result = await extractSourceText({}, formData);
    setState(result);
    setPending(false);
    if (result.text) onText(result.text);
  }
  return <div className="grid gap-2 rounded-xl border border-[#e5ebe4] bg-[#f8faf7] p-3">
    <div className="flex flex-wrap items-center gap-3"><label className="secondary-button cursor-pointer">? Scan textbook photo<input className="sr-only" type="file" accept="image/*" capture="environment" onChange={(event) => { const file = event.target.files?.[0]; if (file) { setImageUrl(URL.createObjectURL(file)); setCrop({ x: 0, y: 0, width: 100, height: 100 }); } }} /></label><span className="text-xs text-[#838b85]">Take or upload a photo, then drag to select the text area.</span></div>
    {imageUrl && <><div className="relative mx-auto max-h-[60vh] w-fit touch-none select-none overflow-hidden rounded-lg" onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); setStart(point(event)); setCrop({ ...point(event), width: 0, height: 0 }); }} onPointerMove={(event) => { if (!start) return; const end = point(event); setCrop({ x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), width: Math.abs(end.x - start.x), height: Math.abs(end.y - start.y) }); }} onPointerUp={() => setStart(undefined)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}<img ref={imageRef} src={imageUrl} alt="Textbook page to crop" className="block max-h-[60vh] max-w-full object-contain" />
      <div className="pointer-events-none absolute border-2 border-[#5262b8] bg-[#5262b8]/10" style={{ left: `${crop.x}%`, top: `${crop.y}%`, width: `${crop.width}%`, height: `${crop.height}%` }} />
    </div><button type="button" className="primary-button justify-self-start" disabled={pending} onClick={() => void scan()}>{pending ? "Reading text…" : "Extract selected text"}</button></>}
    {state.error && <p className="form-error" role="alert">{state.error}</p>}
    {state.text && <p className="text-xs text-[#45684f]" role="status">Text added to the editable source field. Review it before saving.</p>}
  </div>;
}

function GenerateQuestionsForm({ quizId, quizVersion, sources }: { quizId: string; quizVersion: number; sources: EditorSource[] }) {
  const [state, action, pending] = useActionState(generateQuestionsDraft, {} as ActionState);
  return <form action={action} className="question-form"><input type="hidden" name="quiz_id" value={quizId} /><input type="hidden" name="quiz_version" value={quizVersion} />
    <div className="section-kicker">AI-ASSISTED DRAFT</div><p className="editor-hint">Generate source-grounded MCQs for review. Nothing is published automatically.</p>
    <div className="grid gap-3 sm:grid-cols-[1fr_10rem_auto] sm:items-end"><label>Use source<select className="w-full rounded-lg border border-[#dfe6df] bg-white px-3 py-3 text-sm" name="source_id" required defaultValue={sources[0].id}>{sources.map((source) => <option value={source.id} key={source.id}>{source.label}</option>)}</select></label>
      <label>Question count<input name="count" type="number" min={1} max={20} defaultValue={5} required /></label><button className="primary-button" type="submit" disabled={pending}>{pending ? "Generating…" : "Generate questions"}</button></div>
    {state.error && <p className="form-error" role="alert">{state.error}</p>}
  </form>;
}

function QuestionForm({ quizId, quizVersion, sources, question, onCancel }: { quizId: string; quizVersion: number; sources: EditorSource[]; question?: EditorQuestion; onCancel: () => void }) {
  const [state, action, pending] = useActionState(saveQuestionDraft, {} as ActionState);
  const correctOption = question?.options.find((option) => option.is_correct)?.key ?? "A";
  const optionText = (key: string) => question?.options.find((option) => option.key === key)?.text ?? "";
  return (
    <form action={action} className="question-form"><input type="hidden" name="quiz_id" value={quizId} /><input type="hidden" name="quiz_version" value={quizVersion} />{question && <input type="hidden" name="question_id" value={question.id} />}
      <label>Source reference<select className="w-full rounded-lg border border-[#dfe6df] bg-white px-3 py-3 text-sm" name="source_id" required defaultValue={question?.source_id ?? ""}><option value="" disabled>Select a saved source</option>{sources.map((source) => <option value={source.id} key={source.id}>{source.label}</option>)}</select></label>
      <label>Question<textarea name="question_text" rows={3} required maxLength={3000} defaultValue={question?.question_text ?? ""} placeholder="Write a clear question for your students" /></label>
      <div className="option-form-heading"><strong>Answer choices</strong><span>Exactly four options … choose the correct answer</span></div>
      <div className="option-form-grid">{(["A", "B", "C", "D"] as const).map((key) => <label className="option-input-row" key={key}><span className="option-letter">{key}</span><input name={`option_${key}`} required maxLength={1000} defaultValue={optionText(key)} placeholder={`Option ${key}`} /><input className="correct-radio" aria-label={`Mark option ${key} as correct`} type="radio" name="correct_option" value={key} defaultChecked={correctOption === key} /></label>)}</div>
      <label>Explanation <span className="optional">Optional</span><textarea name="explanation" rows={2} defaultValue={question?.explanation ?? ""} placeholder="Help students understand why the answer is correct" /></label>
      {state.error && <p className="form-error" role="alert">{state.error}</p>}
      <div className="form-actions"><button className="secondary-button" type="button" onClick={onCancel}>Cancel</button><button className="primary-button" type="submit" disabled={pending}>{pending ? "Saving…" : question ? "Save changes" : "Save question"}</button></div>
    </form>
  );
}

