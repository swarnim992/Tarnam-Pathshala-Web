"use client";

import { useState, useSyncExternalStore } from "react";
import { useFormStatus } from "react-dom";
import { quizRowAction } from "@/app/teacher/actions";
import { ts } from "@/lib/i18n/staff";
import { siteUrl } from "@/lib/site-url";
import type { Lang } from "@/lib/i18n/config";

function Submit({ label, className }: { label: string; className: string }) {
  const { pending } = useFormStatus();
  return <button type="submit" className={`btn btn-sm ${className}`} disabled={pending} aria-busy={pending}>{pending ? "…" : label}</button>;
}

/** A row button that asks "Sure? Yes / No" inline before it submits (no browser dialogs). */
export function QuizActionButton({ lang, quizId, kind, label, confirmKey, returnTo = "/teacher", variant = "outline" }: {
  lang: Lang;
  quizId: string;
  kind: "end" | "start" | "delete" | "copy" | "publish";
  label: string;
  confirmKey?: "confirmEnd" | "confirmDelete" | "confirmStart" | "confirmPublishNow";
  returnTo?: string;
  variant?: "outline" | "danger" | "primary";
}) {
  const [asking, setAsking] = useState(false);
  const cls = variant === "danger" ? "btn-danger" : variant === "primary" ? "" : "btn-outline";
  if (confirmKey && !asking) return <button type="button" className={`btn btn-sm ${cls}`} onClick={() => setAsking(true)}>{label}</button>;
  return <form action={quizRowAction} className="actions" role={confirmKey ? "alertdialog" : undefined} aria-label={confirmKey ? ts(lang, confirmKey) : undefined}>
    <input type="hidden" name="quiz_id" value={quizId} />
    <input type="hidden" name="kind" value={kind} />
    <input type="hidden" name="return_to" value={returnTo} />
    {confirmKey && <span className="font-semibold">{ts(lang, confirmKey)}</span>}
    <Submit label={confirmKey ? ts(lang, "yes") : label} className={variant === "danger" || confirmKey ? "btn-danger-solid" : cls} />
    {confirmKey && <button type="button" className="btn btn-sm btn-outline" onClick={() => setAsking(false)}>{ts(lang, "no")}</button>}
  </form>;
}

const subscribe = () => () => {};
function useOrigin(): string {
  return useSyncExternalStore(subscribe, () => siteUrl() || window.location.origin, () => siteUrl());
}

export function shareMessage(lang: Lang, title: string, link: string) {
  return `${ts(lang, "shareText")} ${title}\n${link}`;
}

/** Link box with Copy and WhatsApp buttons. */
export function ShareBox({ lang, quizId, title }: { lang: Lang; quizId: string; title: string }) {
  const origin = useOrigin();
  const [copied, setCopied] = useState(false);
  const link = `${origin}/quizzes/${quizId}`;
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* the link stays visible to copy by hand */ }
  }
  return <div className="flex flex-col gap-2">
    <input readOnly className="field field-sm" value={link} aria-label={ts(lang, "quizLink")} onFocus={(event) => event.currentTarget.select()} />
    <div className="actions">
      <button type="button" className="btn btn-sm btn-outline" onClick={copy}>{copied ? ts(lang, "copied") : ts(lang, "copyLink")}</button>
      <a className="btn btn-sm btn-green" href={`https://wa.me/?text=${encodeURIComponent(shareMessage(lang, title, link))}`} target="_blank" rel="noopener noreferrer">{ts(lang, "whatsapp")}</a>
    </div>
  </div>;
}

/** Share button that reveals the link box. */
export function ShareToggle({ lang, quizId, title }: { lang: Lang; quizId: string; title: string }) {
  const [open, setOpen] = useState(false);
  return <div className="flex w-full flex-col gap-2">
    <div><button type="button" className="btn btn-sm btn-green" aria-expanded={open} onClick={() => setOpen(!open)}>{ts(lang, "share")}</button></div>
    {open && <ShareBox lang={lang} quizId={quizId} title={title} />}
  </div>;
}
