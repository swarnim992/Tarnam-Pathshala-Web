"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createAndGenerate } from "@/app/teacher/actions";
import { TextbookScanner } from "./textbook-scanner";
import { ts } from "@/lib/i18n/staff";
import type { Lang } from "@/lib/i18n/config";

export function CreateForm({ lang, classrooms }: { lang: Lang; classrooms: { id: string; name: string }[] }) {
  const router = useRouter();
  const [classId, setClassId] = useState<string>(classrooms.length === 1 ? classrooms[0].id : "");
  const [text, setText] = useState("");
  const [count, setCount] = useState(5);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const chips = [...classrooms, { id: "", name: `${ts(lang, "public")}` }];

  async function generate() {
    if (!text.trim()) { setError(ts(lang, "needText")); return; }
    setError("");
    setBusy(true);
    const result = await createAndGenerate({ text, classroomId: classId || null, count });
    if (result.ok) { router.push(`/teacher/quizzes/${result.quizId}/review`); return; }
    setBusy(false);
    setError(result.error);
  }

  if (busy) return <div className="card card-cream flex flex-col items-center gap-3 text-center" role="status" aria-live="polite">
    <span className="spin" aria-hidden="true" />
    <h2 className="text-2xl">{ts(lang, "generating")}</h2>
    <p className="muted">{ts(lang, "generatingHint")}</p>
  </div>;

  return <>
    <span className="step-label self-start">{ts(lang, "step1")}</span>
    <section aria-labelledby="cls"><h2 id="cls" className="sh mb-2">{ts(lang, "chooseClass")}</h2>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-labelledby="cls">
        {chips.map((chip) => <button key={chip.id || "public"} type="button" role="radio" aria-checked={classId === chip.id} className="chip" aria-current={classId === chip.id ? "true" : undefined} onClick={() => setClassId(chip.id)}>{chip.name}</button>)}
      </div>
    </section>
    <section><label htmlFor="lesson" className="sh mb-2 block">{ts(lang, "pasteLesson")}</label>
      <textarea id="lesson" className="field-area" value={text} maxLength={100000} onChange={(event) => setText(event.target.value)} placeholder={ts(lang, "pastePlaceholder")} />
    </section>
    <TextbookScanner lang={lang} onText={(extracted) => setText((current) => current ? `${current.trimEnd()}\n\n${extracted}` : extracted)} />
    <section><h2 className="sh mb-2">{ts(lang, "questionCount")}</h2>
      <div className="stepper">
        <button type="button" aria-label="-" onClick={() => setCount((value) => Math.max(1, value - 1))}>−</button>
        <span className="num" aria-live="polite">{count}</span>
        <button type="button" aria-label="+" onClick={() => setCount((value) => Math.min(20, value + 1))}>+</button>
      </div>
    </section>
    {error && <p className="err" role="alert">{error}</p>}
    <button type="button" className="btn" onClick={() => void generate()}>{ts(lang, "generate")}</button>
  </>;
}
