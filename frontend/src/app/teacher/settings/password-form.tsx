"use client";

import { useActionState } from "react";
import { changeOwnPassword, type FeedbackState } from "@/app/actions";
import { ts } from "@/lib/i18n/staff";
import type { Lang } from "@/lib/i18n/config";

export function PasswordForm({ lang }: { lang: Lang }) {
  const [state, action, pending] = useActionState<FeedbackState, FormData>(changeOwnPassword, {});
  return <form action={action} className="card flex flex-col gap-3">
    <label className="field-label">{ts(lang, "newPassword")}<input className="field" name="password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required /></label>
    <label className="field-label">{ts(lang, "confirmPassword")}<input className="field" name="confirm_password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required /></label>
    {state.error && <p className="err" role="alert">{state.error}</p>}
    {state.success && <p className="ex" role="status">{state.success}</p>}
    <button className="btn" disabled={pending}>{pending ? "…" : ts(lang, "changePassword")}</button>
  </form>;
}
