import { dictionaries, type MessageKey } from "@/lib/i18n/dict";
import type { Lang } from "@/lib/i18n/config";

/** Bilingual label: Hindi primary with small English beneath in Hindi mode; English only in English mode. */
export function Bi({ lang, k, className = "" }: { lang: Lang; k: MessageKey; className?: string }) {
  if (lang === "en") return <span className={`bi-hi ${className}`}>{dictionaries.en[k]}</span>;
  return <><span className={`bi-hi ${className}`} lang="hi">{dictionaries.hi[k]}</span><span className="bi-en" lang="en">{dictionaries.en[k]}</span></>;
}
