export type Lang = "hi" | "en";
export const LANG_COOKIE = "lang";
export const DEFAULT_LANG: Lang = "hi";

export function normalizeLang(value: string | undefined | null): Lang {
  return value === "en" || value === "hi" ? value : DEFAULT_LANG;
}
