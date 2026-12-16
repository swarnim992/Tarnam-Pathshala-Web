import { setLanguage } from "@/app/actions";
import { t, type Lang } from "@/lib/i18n";

/** Pill Hindi/English switch (one button); stores the choice in the `lang` cookie. */
export function LanguageToggle({ lang }: { lang: Lang; onDark?: boolean }) {
  return <form action={setLanguage}><input type="hidden" name="lang" value={lang === "hi" ? "en" : "hi"} /><button aria-label={t(lang, "nav.langLabel")} className="lang-sw shrink-0" lang={lang === "hi" ? "en" : "hi"}><span className={lang === "hi" ? "on" : ""} aria-hidden="true">हिंदी</span><span className={lang === "en" ? "on" : ""} aria-hidden="true">EN</span></button></form>;
}
