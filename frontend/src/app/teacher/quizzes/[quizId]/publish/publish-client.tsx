"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { publishDraft, suggestTitle } from "@/app/teacher/actions";
import { ShareBox } from "@/app/teacher/quiz-controls";
import { TimingFields, durationInput, initialTiming, type Timing } from "@/app/teacher/timing-fields";
import { StepBar } from "@/components/step-bar";
import { SparkleIcon } from "@/components/icons";
import { ts } from "@/lib/i18n/staff";
import type { Lang } from "@/lib/i18n/config";

export function PublishClient({ lang, quizId, initialTitle, initialClassId, savedTiming, classrooms }: {
  lang: Lang;
  quizId: string;
  initialTitle: string;
  initialClassId: string | null;
  savedTiming: { starts_at: string | null; duration_minutes: number | null; closes_end_of_day: boolean };
  classrooms: { id: string; name: string }[];
}) {
  const [title, setTitle] = useState(initialTitle);
  const [suggestion, setSuggestion] = useState<string | null>(null);
  const [classId, setClassId] = useState(initialClassId ?? "");
  const [timing, setTiming] = useState<Timing>(() => initialTiming(savedTiming));
  const [busy, setBusy] = useState<"publish" | "draft" | null>(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState<{ title: string; published: boolean } | null>(null);

  // A draft saved from this step keeps its title; only a fresh one takes the AI suggestion.
  const wasSaved = savedTiming.starts_at !== null || savedTiming.duration_minutes !== null || savedTiming.closes_end_of_day;

  useEffect(() => {
    let cancelled = false;
    void suggestTitle(quizId).then((result) => {
      if (cancelled || !result.ok) return;
      setSuggestion(result.title);
      if (!wasSaved) setTitle((current) => (current === initialTitle ? result.title : current));
    });
    return () => { cancelled = true; };
  }, [quizId, initialTitle, wasSaved]);

  async function save(publish: boolean) {
    if (!title.trim()) { setError(ts(lang, "needTitle")); return; }
    if (timing.when === "pick" && !timing.pickedAt) { setError(ts(lang, "needFuture")); return; }
    setError("");
    setBusy(publish ? "publish" : "draft");
    const result = await publishDraft({
      quizId,
      title,
      classroomId: classId || null,
      startsAtLocal: timing.when === "pick" ? timing.pickedAt : null,
      duration: durationInput(timing.choice),
      publish,
    });
    setBusy(null);
    if (result.ok) setDone({ title: result.title, published: result.published }); else setError(result.error);
  }

  if (done && !done.published) return <>
    <div className="card card-cream flex flex-col gap-3">
      <h1 className="text-[1.75rem]">{ts(lang, "draftSaved")}</h1>
      <p className="font-semibold">{done.title}</p>
      <p className="muted">{ts(lang, "draftSavedHint")}</p>
    </div>
    <Link href="/teacher" className="btn btn-outline">{ts(lang, "teacherHome")}</Link>
  </>;

  if (done) return <>
    <div className="card card-cream flex flex-col gap-3">
      <h1 className="text-[1.75rem]">{ts(lang, "published")}</h1>
      <p className="font-semibold">{done.title}</p>
      <h2 className="sh">{ts(lang, "share")}</h2>
      <ShareBox lang={lang} quizId={quizId} title={done.title} />
    </div>
    <Link href="/teacher" className="btn btn-outline">{ts(lang, "teacherHome")}</Link>
  </>;

  const classChips = [{ id: "", name: ts(lang, "public") }, ...classrooms];

  return <>
    <StepBar label={ts(lang, "step3")} step={3} />
    <section><label htmlFor="title" className="field-label">{ts(lang, "quizTitle")}{suggestion !== null && title === suggestion && <span className="ai-chip ml-2 align-middle"><SparkleIcon size={16} />{ts(lang, "suggested")}</span>}</label>
      <input id="title" className="field" value={title} maxLength={240} onChange={(event) => setTitle(event.target.value)} />
    </section>
    <section><h2 className="sh mb-2">{ts(lang, "class")}</h2>
      <div className="flex flex-wrap gap-2" role="radiogroup">
        {classChips.map((chip) => <button key={chip.id || "public"} type="button" role="radio" aria-checked={classId === chip.id} className="chip" aria-current={classId === chip.id ? "true" : undefined} onClick={() => setClassId(chip.id)}>{chip.name}</button>)}
      </div>
    </section>
    <TimingFields lang={lang} value={timing} onChange={setTiming} />
    <p className="ex">{ts(lang, "answersAfter")}</p>
    {error && <p className="err" role="alert">{error}</p>}
    <button type="button" className="btn" disabled={busy !== null} onClick={() => void save(true)}>{busy === "publish" ? ts(lang, "publishing") : ts(lang, "publish")}</button>
    <button type="button" className="btn btn-outline" disabled={busy !== null} onClick={() => void save(false)}>{busy === "draft" ? ts(lang, "savingDraft") : ts(lang, "saveDraft")}</button>
    <Link href={`/teacher/quizzes/${quizId}/review`} className="btn btn-outline">{ts(lang, "back")}</Link>
  </>;
}
