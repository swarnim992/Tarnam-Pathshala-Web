"use client";

import { useActionState, useState } from "react";
import type { Feedback } from "@/app/admin/actions";
import { ts } from "@/lib/i18n/staff";
import type { Lang } from "@/lib/i18n/config";

/** A form wired to a server action with inline success/error text. With `confirm`, the button first asks "Sure? Yes / No". */
export function ActionForm({ action, lang, children, label, className = "", buttonClass = "", confirm = false, fieldsOnly = false }: {
  action: (state: Feedback, formData: FormData) => Promise<Feedback>;
  lang: Lang;
  children?: React.ReactNode;
  label: string;
  className?: string;
  buttonClass?: string;
  confirm?: boolean;
  fieldsOnly?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const [asking, setAsking] = useState(false);
  const submitClass = `btn btn-sm ${buttonClass}`;
  return <form action={(formData) => { setAsking(false); formAction(formData); }} className={`flex flex-col gap-2 ${className}`}>
    {children}
    {confirm && !asking
      ? <div><button type="button" className={submitClass} onClick={() => setAsking(true)}>{label}</button></div>
      : <div className="actions">
        {confirm && <span className="font-semibold">{ts(lang, "sure")}</span>}
        <button type="submit" className={confirm ? "btn btn-sm btn-danger-solid" : submitClass} disabled={pending}>{pending ? "…" : confirm ? ts(lang, "yes") : label}</button>
        {confirm && <button type="button" className="btn btn-sm btn-outline" onClick={() => setAsking(false)}>{ts(lang, "no")}</button>}
      </div>}
    {!fieldsOnly && state.error && <p className="err" role="alert">{state.error}</p>}
    {!fieldsOnly && state.success && <p className="ex" role="status">{state.success}</p>}
  </form>;
}
