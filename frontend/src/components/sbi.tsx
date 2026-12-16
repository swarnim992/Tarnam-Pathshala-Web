import { staff, type StaffKey } from "@/lib/i18n/staff";
import type { Lang } from "@/lib/i18n/config";

/** Bilingual staff label: Hindi with small English beneath in Hindi mode, English only in English mode. */
export function SBi({ lang, k, className = "" }: { lang: Lang; k: StaffKey; className?: string }) {
  if (lang === "en") return <span className={`bi-hi ${className}`}>{staff[k].en}</span>;
  return <><span className={`bi-hi ${className}`} lang="hi">{staff[k].hi}</span><span className="bi-en" lang="en">{staff[k].en}</span></>;
}
