"use client";

import { useActionState } from "react";
import type { ActionState } from "@/app/actions";
import { ts } from "@/lib/i18n/staff";
import type { Lang } from "@/lib/i18n/config";

export function LoginForm({ lang, action }: { lang: Lang; action: (state: ActionState, formData: FormData) => Promise<ActionState> }) {
  const [state, formAction, pending] = useActionState(action, {});
  return <form action={formAction} className="card flex flex-col gap-4">
    <label className="block"><span className="field-label">{ts(lang, "loginEmail")}</span>
      <input className="field" name="email" type="email" inputMode="email" autoComplete="username" required /></label>
    <label className="block"><span className="field-label">{ts(lang, "loginPassword")}</span>
      <input className="field" name="password" type="password" autoComplete="current-password" required /></label>
    {state.error && <p className="err" role="alert">{state.error}</p>}
    <button className="btn btn-maroon" type="submit" disabled={pending}>{pending ? ts(lang, "loginBusy") : ts(lang, "loginSubmit")}</button>
    <p className="muted m-0 text-center">{ts(lang, "loginFoot")}</p>
  </form>;
}
