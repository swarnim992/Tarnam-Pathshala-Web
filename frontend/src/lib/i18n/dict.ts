import { en } from "./en";
import { hi, type MessageKey } from "./hi";
import type { Lang } from "./config";

// Client-safe (no next/headers): import from here inside "use client" components.
export const dictionaries: Record<Lang, Record<MessageKey, string>> = { hi, en };

/** Look up a UI string. Falls back to Hindi, then to the key itself. */
export function t(lang: Lang, key: MessageKey): string {
  return dictionaries[lang][key] ?? hi[key] ?? key;
}

export type { MessageKey };
