"use client";

import { useActionState } from "react";
import Link from "next/link";
import type { ActionState } from "@/app/actions";

export function LoginForm({ action }: { action: (state: ActionState, formData: FormData) => Promise<ActionState> }) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <main className="login-page"><section className="login-card"><Link className="brand login-brand" href="/"><span className="brand-mark">ॐ</span><span><strong>tarnam</strong><small>PATHSHALA</small></span></Link><div className="eyebrow"><span className="eyebrow-dot" /> TEACHER & ADMIN</div><h1>Welcome to your<br /><em>teaching space.</em></h1><p>Sign in to create quizzes and guide your students along the path of learning.</p><form action={formAction} className="login-form"><label>Email address<input name="email" type="email" autoComplete="username" required placeholder="you@school.org" /></label><label>Password<input name="password" type="password" autoComplete="current-password" required placeholder="Enter your password" /></label>{state.error && <p className="form-error" role="alert">{state.error}</p>}<button className="primary-button login-submit" type="submit" disabled={pending}>{pending ? "Signing in…" : "Sign in →"}</button></form><div className="login-foot">Access is managed by your Pathshala administrator.<br /><Link href="/student/login">Student? Verify your phone to continue →</Link></div></section><aside className="login-aside"><span className="section-kicker">A THOUGHT FOR THE JOURNEY</span><blockquote>“By education, one can attain liberation.”</blockquote><span className="login-quote-credit">A Jain teaching · Learn with intention</span><span className="login-aside-mark">✳</span></aside></main>
  );
}
