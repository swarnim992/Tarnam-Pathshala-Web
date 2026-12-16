import type { HelpSection } from "@/lib/i18n/help";
import type { Lang } from "@/lib/i18n/config";
import { CONTACT_EMAIL, CREATOR_NAME } from "@/lib/site-contact";

type Pair = { hi: string; en: string };

/** Large numbered steps, Hindi first with one short English line beneath. */
export function HelpContent({ lang, content }: { lang: Lang; content: { title: Pair; sections: HelpSection[] } }) {
  const line = (p: Pair) => lang === "en" ? <span>{p.en}</span> : <><span lang="hi">{p.hi}</span><span className="bi-en" lang="en">{p.en}</span></>;
  return <>
    <h1 className="text-[2rem] leading-tight">{line(content.title)}</h1>
    <div className="mand" aria-hidden="true" />
    {content.sections.map((section) => <section key={section.title.en} className="card flex flex-col gap-3">
      <h2 className="text-[1.5rem] leading-snug">{line(section.title)}</h2>
      <ol className="m-0 flex list-none flex-col gap-3 p-0">
        {section.steps.map((step, i) => <li key={step.en} className="flex items-start gap-3">
          <span className="ltr" aria-hidden="true">{i + 1}</span>
          <span className="min-w-0 text-[1.1875rem] leading-snug">{line(step)}</span>
        </li>)}
      </ol>
    </section>)}
    <section className="card flex flex-col gap-2">
      <h2 className="text-[1.5rem] leading-snug">{line({ hi: "संपर्क करें", en: "Contact" })}</h2>
      <p className="m-0 text-[1.1875rem] leading-snug">{line({ hi: "सहायता या सुझाव के लिए ईमेल करें:", en: "For help or suggestions, email:" })}</p>
      <a className="text-[1.1875rem] font-semibold break-all" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
      <p className="m-0 text-base">{line({ hi: `निर्माता: ${CREATOR_NAME}`, en: `Created by ${CREATOR_NAME}` })}</p>
    </section>
  </>;
}
