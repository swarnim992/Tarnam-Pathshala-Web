import Link from "next/link";
import { CONTACT_EMAIL, CREATOR_NAME } from "@/lib/site-contact";
import { BrandLogo } from "@/components/brand-logo";
import { LanguageToggle } from "@/components/language-toggle";
import { TextSizeToggle } from "@/components/text-size";
import { Bi } from "@/components/bi";
import { HomeIcon } from "@/components/icons";
import { t, type Lang } from "@/lib/i18n";

/** Header (logo slot, name, language and text-size switches), Jain-flag strip, content and footer. */
export function ParticipantShell({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  const [name, place] = t(lang, "site.name").split(", ");
  return <div className="pw">
    <header>
      <div className="flex items-center gap-2.5 bg-maroon px-4 py-3 text-white">
        <Link href="/" className="flex min-w-0 flex-1 items-center gap-2.5 !text-white no-underline" aria-label={t(lang, "site.name")}>
          <BrandLogo alt={t(lang, "site.logoAlt")} />
          <span className="min-w-0"><span className="block text-[1.0625rem] leading-tight [font-family:var(--font-heading)]">{name}</span><span className="block text-[0.9375rem] text-gold-soft">{place}</span></span>
        </Link>
        <LanguageToggle lang={lang} onDark />
        <TextSizeToggle label={t(lang, "nav.textSize")} />
      </div>
      <div className="flag" aria-hidden="true" />
    </header>
    <main className="pw-wrap flex-1">{children}</main>
    <footer className="mt-4 border-t border-gold bg-cream px-4 py-4 text-center">
      <nav aria-label="footer" className="mx-auto flex max-w-xl flex-col items-center gap-2">
        <Link href="/leaderboard" className="font-semibold"><Bi lang={lang} k="nav.monthly" /></Link>
        <Link href="/help" className="font-semibold"><Bi lang={lang} k="nav.help" /></Link>
        <Link href="/login" className="text-base">{t(lang, "site.footerTeacher")}</Link>
        <p className="m-0 text-base">{t(lang, "site.createdBy")}: {CREATOR_NAME} · <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p>
      </nav>
    </footer>
  </div>;
}

export function HomeLink({ lang }: { lang: Lang }) {
  return <Link href="/" className="btn btn-outline !min-h-14"><HomeIcon size={22} /><span><Bi lang={lang} k="nav.home" /></span></Link>;
}
