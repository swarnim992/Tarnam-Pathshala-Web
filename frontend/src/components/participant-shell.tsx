import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";
import { LanguageToggle } from "@/components/language-toggle";
import { TextSizeToggle } from "@/components/text-size";
import { Watermark } from "@/components/watermark";
import { Bi } from "@/components/bi";
import { HomeIcon } from "@/components/icons";
import { t, type Lang } from "@/lib/i18n";

/** Header (logo slot, name, language and text-size switches), content and footer. */
export function ParticipantShell({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  const [name, place] = t(lang, "site.name").split(", ");
  return <div className="pw">
    <Watermark />
    <header className="hdr">
      <div className="hdr-in">
        <Link href="/" className="flex min-w-0 flex-1 items-center gap-2.5 no-underline" aria-label={t(lang, "site.name")}>
          <BrandLogo alt={t(lang, "site.logoAlt")} />
          <span className="hdr-ttl min-w-0">{name}<small>{place}</small></span>
        </Link>
        <LanguageToggle lang={lang} />
        <TextSizeToggle label={t(lang, "nav.textSize")} />
      </div>
    </header>
    <main className="pw-wrap flex-1">{children}</main>
    <footer className="relative z-[1] mt-4 border-t border-[#F1E6D8] bg-white/70 px-4 py-4 text-center">
      <nav aria-label="footer" className="mx-auto flex max-w-xl flex-col items-center gap-2">
        <Link href="/leaderboard" className="font-semibold"><Bi lang={lang} k="nav.monthly" /></Link>
        <Link href="/help" className="font-semibold"><Bi lang={lang} k="nav.help" /></Link>
        <Link href="/login" className="text-base font-semibold">{t(lang, "site.footerTeacher")}</Link>
      </nav>
    </footer>
  </div>;
}

export function HomeLink({ lang }: { lang: Lang }) {
  return <Link href="/" className="btn btn-outline !min-h-14"><HomeIcon size={22} /><span><Bi lang={lang} k="nav.home" /></span></Link>;
}
