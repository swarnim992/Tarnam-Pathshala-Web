"use client";

import Link from "next/link";
import { useActionState } from "react";
import { createQuizDraft } from "@/app/actions";

export function QuizDraftForm() {
  const [state, action, pending] = useActionState(createQuizDraft, {});
  return (
    <main className="form-page">
      <header className="form-topbar"><Link className="form-brand" href="/teacher"><span className="brand-mark">T</span><strong>tarnam <small>PATHSHALA</small></strong></Link><Link className="form-back" href="/teacher">← Back to workspace</Link></header>
      <section className="form-panel">
        <div className="eyebrow"><span className="eyebrow-dot" /> QUIZ LIBRARY</div>
        <h1>Create a quiz draft</h1>
        <p className="form-intro">Start with the basics. You can add questions and source material after saving.</p>
        <form action={action} className="quiz-form">
          <label>Quiz title<input name="title" required maxLength={240} placeholder="e.g. The Five Great Vows" /></label>
          <label>Short description <span className="optional">Optional</span><textarea name="description" rows={3} placeholder="What will students explore in this quiz?" /></label>
          <div className="form-row"><label>Language<select name="language" defaultValue="en"><option value="en">English</option><option value="hi">Hindi</option></select></label><label>Chapter or topic <span className="optional">Optional</span><input name="chapter" placeholder="e.g. Chapter 3" /></label></div>
          <label>Schedule for <span className="optional">Optional · India time</span><input name="starts_at" type="datetime-local" /></label>
          {state.error && <p className="form-error" role="alert">{state.error}</p>}
          <div className="form-actions"><Link className="secondary-button" href="/teacher">Cancel</Link><button className="primary-button" type="submit" disabled={pending}>{pending ? "Saving…" : "Save draft →"}</button></div>
        </form>
        <p className="form-note">A draft is private to you. Publishing and sharing are separate steps.</p>
      </section>
    </main>
  );
}
