import { setLanguage } from "@/app/actions";
import { t, type Lang } from "@/lib/i18n";

/** One-button Hindi/English switch; stores the choice in the `lang` cookie. */
export function LanguageToggle({ lang, onDark = false }: { lang: Lang; onDark?: boolean }) {
  return <form action={setLanguage}><input type="hidden" name="lang" value={lang === "hi" ? "en" : "hi"} /><button aria-label={t(lang, "nav.langLabel")} className={`h-11 shrink-0 rounded-full border px-3 text-base font-semibold ${onDark ? "border-gold bg-transparent text-white" : "border-[#d9d7cd] text-[#293248]"}`} lang={lang === "hi" ? "en" : "hi"}>{lang === "hi" ? "हिंदी | English" : "English | हिंदी"}</button></form>;
}
