"use client";

import Link from "next/link";
import { useActionState } from "react";
import { createQuizDraft } from "@/app/actions";

export function QuizDraftForm({ classrooms }: { classrooms: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState(createQuizDraft, {});
  return (
    <section className="form-panel workspace-form-panel">
        <div className="eyebrow"><span className="eyebrow-dot" /> QUIZ LIBRARY</div>
        <h1>Create a quiz draft</h1>
        <p className="form-intro">Start with the basics. You can add questions and source material after saving.</p>
        <form action={action} className="quiz-form">
          <label>Quiz title<input name="title" required maxLength={240} placeholder="e.g. The Five Great Vows" /></label>
          <label>Short description <span className="optional">Optional</span><textarea name="description" rows={3} placeholder="What will students explore in this quiz?" /></label>
          <div className="form-row"><label>Language<select name="language" defaultValue="hi"><option value="hi">Hindi</option><option value="en">English</option></select></label><label>Chapter or topic <span className="optional">Optional</span><input name="chapter" placeholder="e.g. Chapter 3" /></label></div>
          <label>Class <span className="optional">Who is this quiz for?</span><select name="classroom_id" defaultValue=""><option value="">सभी के लिए / Public</option>{classrooms.map((classroom) => <option key={classroom.id} value={classroom.id}>{classroom.name}</option>)}</select></label>
          <label>Schedule for <span className="optional">Optional · India time</span><input name="starts_at" type="datetime-local" /></label>
          <label>Duration in minutes <span className="optional">Optional · closes automatically; leave empty to end it yourself</span><input name="duration_minutes" type="number" min={1} max={20160} step={1} placeholder="e.g. 30" /></label>
          {state.error && <p className="form-error" role="alert">{state.error}</p>}
          <div className="form-actions"><Link className="secondary-button" href="/teacher">Cancel</Link><button className="primary-button" type="submit" disabled={pending}>{pending ? "Saving…" : "Save draft →"}</button></div>
        </form>
        <p className="form-note">A draft is private to you. Publishing and sharing are separate steps.</p>
    </section>
  );
}
