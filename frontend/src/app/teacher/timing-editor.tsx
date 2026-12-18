"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { retimeQuiz } from "@/app/teacher/actions";
import { TimingFields, durationInput, initialTiming, type Timing } from "@/app/teacher/timing-fields";
import { ts } from "@/lib/i18n/staff";
import type { Lang } from "@/lib/i18n/config";
import type { StaffQuiz } from "@/lib/staff";

/** "Change time" button that opens the timing chips for a scheduled or open quiz. */
export function TimingEditor({ lang, quiz }: { lang: Lang; quiz: StaffQuiz }) {
  const router = useRouter();
  const open = quiz.state === "active";
  const [editing, setEditing] = useState(false);
  const [timing, setTiming] = useState<Timing>(() => initialTiming(quiz));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!editing) return <button type="button" className="btn btn-sm btn-outline" onClick={() => setEditing(true)}>{ts(lang, "changeTime")}</button>;

  async function save() {
    if (!open && timing.when === "pick" && !timing.pickedAt) { setError(ts(lang, "needFuture")); return; }
    setError("");
    setBusy(true);
    const result = await retimeQuiz({
      quizId: quiz.id,
      startsAtLocal: !open && timing.when === "pick" ? timing.pickedAt : null,
      duration: durationInput(timing.choice),
    });
    setBusy(false);
    if (!result.ok) { setError(result.error); return; }
    setEditing(false);
    router.refresh();
  }

  return <div className="card flex w-full flex-col gap-3">
    <TimingFields lang={lang} value={timing} onChange={setTiming} closeOnly={open} />
    {error && <p className="err" role="alert">{error}</p>}
    <div className="actions">
      <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void save()}>{busy ? "…" : ts(lang, "saveTime")}</button>
      <button type="button" className="btn btn-sm btn-outline" disabled={busy} onClick={() => setEditing(false)}>{ts(lang, "cancel")}</button>
    </div>
  </div>;
}
