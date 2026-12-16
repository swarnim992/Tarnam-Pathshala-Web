import { setLanguage } from "@/app/actions";
import { t, type Lang } from "@/lib/i18n";

/** One-button Hindi/English switch; stores the choice in the `lang` cookie. */
export function LanguageToggle({ lang }: { lang: Lang }) {
  return <form action={setLanguage}><input type="hidden" name="lang" value={lang === "hi" ? "en" : "hi"} /><button className="rounded-full border border-[#d9d7cd] px-3.5 py-2 text-xs font-bold text-[#293248] transition hover:border-[#202a3c] hover:bg-white" lang={lang === "hi" ? "en" : "hi"}>{t(lang, "nav.language")}</button></form>;
}
