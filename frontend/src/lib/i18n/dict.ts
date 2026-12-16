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

/** "45 मिनट", "10 घंटे", "1 घंटा 30 मिनट" — a readable duration. */
export function formatDuration(lang: Lang, minutes: number): string {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  const hi = lang === "hi";
  const hourWord = hi ? (h === 1 ? "घंटा" : "घंटे") : (h === 1 ? "hr" : "hrs");
  const minWord = hi ? "मिनट" : "min";
  if (h === 0) return `${m} ${minWord}`;
  return m ? `${h} ${hourWord} ${m} ${minWord}` : `${h} ${hourWord}`;
}
