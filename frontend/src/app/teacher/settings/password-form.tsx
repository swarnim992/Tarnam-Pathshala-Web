"use client";

import Link from "next/link";
import { useActionState } from "react";
import { changeOwnPassword, type FeedbackState } from "@/app/actions";

const inputClass = "w-full rounded-lg border border-[#dfe6df] bg-white px-3 py-2.5 text-sm text-[#26342e] outline-none transition focus:border-[#66836c] focus:ring-2 focus:ring-[#66836c]/15";

export function PasswordForm({ returnHref = "/teacher" }: { returnHref?: string }) {
  const [state, action, pending] = useActionState<FeedbackState, FormData>(changeOwnPassword, {});
  return <form action={action} className="mt-6 grid gap-4">
    <label className="grid gap-1.5 text-xs font-semibold text-[#59655d]">New password<input className={inputClass} name="password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required /></label>
    <label className="grid gap-1.5 text-xs font-semibold text-[#59655d]">Confirm new password<input className={inputClass} name="confirm_password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required /></label>
    {state.error && <p role="alert" className="text-sm text-[#8f4d39]">{state.error}</p>}
    {state.success && <p role="status" className="text-sm text-[#426349]">{state.success}</p>}
    <div className="flex flex-wrap gap-3">
      <button disabled={pending} className="rounded-lg bg-[#355d49] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">{pending ? "Updating..." : "Update password"}</button>
      <Link href={returnHref} className="rounded-lg border border-[#d8e2d8] px-4 py-2.5 text-sm font-semibold text-[#45684f]">Back to workspace</Link>
    </div>
  </form>;
}
