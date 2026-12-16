import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";
import { LanguageToggle } from "@/components/language-toggle";
import { TextSizeToggle } from "@/components/text-size";
import { StaffNav } from "@/components/staff-nav";
import { signOut } from "@/app/actions";
import { t, type Lang } from "@/lib/i18n";
import { ts } from "@/lib/i18n/staff";

/** Top bar (phones and desktop), navigation and content for teacher and admin pages. */
export function StaffShell({ lang, isAdmin, name, children }: { lang: Lang; isAdmin: boolean; name: string; children: React.ReactNode }) {
  const [site, place] = t(lang, "site.name").split(", ");
  return <div className="pw">
    <header>
      <div className="flex flex-wrap items-center gap-2.5 bg-maroon px-4 py-3 text-white">
        <Link href="/teacher" className="flex min-w-0 flex-1 items-center gap-2.5 !text-white no-underline" aria-label={t(lang, "site.name")}>
          <BrandLogo alt={t(lang, "site.logoAlt")} />
          <span className="min-w-0"><span className="block text-[1.0625rem] leading-tight [font-family:var(--font-heading)]">{site}</span><span className="block text-base text-gold-soft">{place}</span></span>
        </Link>
        <LanguageToggle lang={lang} onDark />
        <TextSizeToggle label={t(lang, "nav.textSize")} />
      </div>
      <div className="flag" aria-hidden="true" />
      <div className="border-b border-gold bg-cream">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-2 px-4 py-2">
          <StaffNav lang={lang} isAdmin={isAdmin} />
          <form action={signOut} className="ml-auto flex items-center gap-2">
            <span className="hidden max-w-40 truncate text-base text-muted sm:inline">{name}</span>
            <button type="submit" className="btn btn-outline btn-sm">{ts(lang, "signOut")}</button>
          </form>
        </div>
      </div>
    </header>
    <main className="pw-wrap flex-1" style={{ maxWidth: "48rem" }}>{children}</main>
  </div>;
}
