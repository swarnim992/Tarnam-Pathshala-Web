import { cookies } from "next/headers";
import { en } from "./en";
import { hi, type MessageKey } from "./hi";

import { DEFAULT_LANG, LANG_COOKIE, normalizeLang, type Lang } from "./config";

export { DEFAULT_LANG, LANG_COOKIE, normalizeLang };
export type { Lang };

const dictionaries: Record<Lang, Record<MessageKey, string>> = { hi, en };

/** Server-side: the visitor's language, from the `lang` cookie (Hindi by default). */
export async function getLang(): Promise<Lang> {
  return normalizeLang((await cookies()).get(LANG_COOKIE)?.value);
}

/** Look up a UI string. Falls back to Hindi, then to the key itself. */
export function t(lang: Lang, key: MessageKey): string {
  return dictionaries[lang][key] ?? hi[key] ?? key;
}

export type { MessageKey };
