import { Suspense } from "react";
import { getLang } from "@/lib/i18n";
import { HtmlLangSetter } from "./html-lang-setter";

async function CurrentLang() {
  return <HtmlLangSetter lang={await getLang()} />;
}

/**
 * Keeps <html lang> in step with the `lang` cookie. The root layout is prerendered
 * (Cache Components), so it cannot read cookies itself; the server-rendered default is
 * Hindi and this corrects it for English visitors as soon as the page hydrates.
 */
export function HtmlLang() {
  return <Suspense fallback={null}><CurrentLang /></Suspense>;
}
