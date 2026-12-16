"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { publishDraft, suggestTitle } from "@/app/teacher/actions";
import { ShareBox } from "@/app/teacher/quiz-controls";
import { StepBar } from "@/components/step-bar";
import { SparkleIcon } from "@/components/icons";
import { ts } from "@/lib/i18n/staff";
import type { Lang } from "@/lib/i18n/config";

type Choice = "10" | "15" | "30" | "day" | "manual";

export function PublishClient({ lang, quizId, initialTitle, initialClassId, classrooms }: {
  lang: Lang;
  quizId: string;
  initialTitle: string;
  initialClassId: string | null;
  classrooms: { id: string; name: string }[];
}) {
  const [title, setTitle] = useState(initialTitle);
  const [suggestion, setSuggestion] = useState<string | null>(null);
  const [classId, setClassId] = useState(initialClassId ?? "");
  const [when, setWhen] = useState<"now" | "pick">("now");
  const [pickedAt, setPickedAt] = useState("");
  const [choice, setChoice] = useState<Choice>("15");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<{ title: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    void suggestTitle(quizId).then((result) => {
      if (cancelled || !result.ok) return;
      setSuggestion(result.title);
      setTitle((current) => (current === initialTitle ? result.title : current));
    });
    return () => { cancelled = true; };
  }, [quizId, initialTitle]);

  async function publish() {
    if (!title.trim()) { setError(ts(lang, "needTitle")); return; }
    if (when === "pick" && !pickedAt) { setError(ts(lang, "needFuture")); return; }
    setError("");
    setBusy(true);
    const result = await publishDraft({
      quizId,
      title,
      classroomId: classId || null,
      startsAtLocal: when === "pick" ? pickedAt : null,
      duration: choice === "manual" ? { kind: "manual" } : choice === "day" ? { kind: "wholeDay" } : { kind: "minutes", value: Number(choice) },
    });
    setBusy(false);
    if (result.ok) setDone({ title: result.title }); else setError(result.error);
  }

  if (done) return <>
    <div className="card card-cream flex flex-col gap-3">
      <h1 className="text-[1.75rem]">{ts(lang, "published")}</h1>
      <p className="font-semibold">{done.title}</p>
      <h2 className="sh">{ts(lang, "share")}</h2>
      <ShareBox lang={lang} quizId={quizId} title={done.title} />
    </div>
    <Link href="/teacher" className="btn btn-outline">{ts(lang, "teacherHome")}</Link>
  </>;

  const durations: { id: Choice; label: string }[] = [
    { id: "10", label: `10 ${ts(lang, "minutes")}` },
    { id: "15", label: `15 ${ts(lang, "minutes")}` },
    { id: "30", label: `30 ${ts(lang, "minutes")}` },
    { id: "day", label: ts(lang, "wholeDay") },
    { id: "manual", label: ts(lang, "iWillEnd") },
  ];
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
    <section><h2 className="sh mb-2">{ts(lang, "whenStart")}</h2>
      <div className="flex flex-wrap gap-2" role="radiogroup">
        <button type="button" role="radio" aria-checked={when === "now"} className="chip" aria-current={when === "now" ? "true" : undefined} onClick={() => setWhen("now")}>{ts(lang, "now")}</button>
        <button type="button" role="radio" aria-checked={when === "pick"} className="chip" aria-current={when === "pick" ? "true" : undefined} onClick={() => setWhen("pick")}>{ts(lang, "pickTime")}</button>
      </div>
      {when === "pick" && <label className="field-label mt-3">{ts(lang, "dateTime")}<input type="datetime-local" className="field" value={pickedAt} onChange={(event) => setPickedAt(event.target.value)} /></label>}
    </section>
    <section><h2 className="sh mb-2">{ts(lang, "duration")}</h2>
      <div className="flex flex-wrap gap-2" role="radiogroup">
        {durations.map((item) => <button key={item.id} type="button" role="radio" aria-checked={choice === item.id} className="chip" aria-current={choice === item.id ? "true" : undefined} onClick={() => setChoice(item.id)}>{item.label}</button>)}
      </div>
    </section>
    <p className="ex">{ts(lang, "answersAfter")}</p>
    {error && <p className="err" role="alert">{error}</p>}
    <button type="button" className="btn" disabled={busy} onClick={() => void publish()}>{busy ? ts(lang, "publishing") : ts(lang, "publish")}</button>
    <Link href={`/teacher/quizzes/${quizId}/review`} className="btn btn-outline">{ts(lang, "back")}</Link>
  </>;
}
