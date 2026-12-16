import { cookies } from "next/headers";
import { DEFAULT_LANG, LANG_COOKIE, normalizeLang, type Lang } from "./config";
import { t, type MessageKey } from "./dict";

export { DEFAULT_LANG, LANG_COOKIE, normalizeLang, t };
export type { Lang, MessageKey };

/** Server-side: the visitor's language, from the `lang` cookie (Hindi by default). */
export async function getLang(): Promise<Lang> {
  return normalizeLang((await cookies()).get(LANG_COOKIE)?.value);
}
