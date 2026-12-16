import type { Lang } from "./i18n/config";

const TZ = "Asia/Kolkata";
const HI_MONTHS = ["जन॰", "फ़र॰", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अग॰", "सित॰", "अक्टू॰", "नव॰", "दिस॰"];
const EN_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const HI_MONTH_FULL = ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"];
export const EN_MONTH_FULL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function parts(date: Date) {
  const map: Record<string, string> = {};
  for (const part of new Intl.DateTimeFormat("en-GB", { timeZone: TZ, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", hour12: false }).formatToParts(date)) {
    map[part.type] = part.value;
  }
  return { year: Number(map.year), month: Number(map.month), day: Number(map.day), hour: Number(map.hour) % 24, minute: Number(map.minute) };
}

/** Clock time in Asia/Kolkata, e.g. "शाम 7:00 बजे" / "7:00 PM". */
export function formatClock(iso: string, lang: Lang): string {
  const { hour, minute } = parts(new Date(iso));
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  const mm = String(minute).padStart(2, "0");
  if (lang === "en") return `${h12}:${mm} ${hour < 12 ? "AM" : "PM"}`;
  const period = hour < 4 ? "रात" : hour < 12 ? "सुबह" : hour < 16 ? "दोपहर" : hour < 20 ? "शाम" : "रात";
  return `${period} ${h12}:${mm} बजे`;
}

/** Day label relative to `now`: आज / कल / "12 दिस॰". */
export function formatDay(iso: string, now: Date, lang: Lang): string {
  const d = parts(new Date(iso));
  const n = parts(now);
  const dayNumber = (p: { year: number; month: number; day: number }) => Date.UTC(p.year, p.month - 1, p.day) / 86_400_000;
  const diff = dayNumber(d) - dayNumber(n);
  if (diff === 0) return lang === "hi" ? "आज" : "Today";
  if (diff === 1) return lang === "hi" ? "कल" : "Tomorrow";
  if (diff === -1) return lang === "hi" ? "बीता कल" : "Yesterday";
  return `${d.day} ${(lang === "hi" ? HI_MONTHS : EN_MONTHS)[d.month - 1]}`;
}

export function formatDayTime(iso: string, now: Date, lang: Lang): string {
  return `${formatDay(iso, now, lang)}, ${formatClock(iso, lang)}`;
}

export function currentMonth(now: Date): string {
  const p = parts(now);
  return `${p.year}-${String(p.month).padStart(2, "0")}`;
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const index = y * 12 + (m - 1) + delta;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

export function monthLabel(month: string, lang: Lang): string {
  const [y, m] = month.split("-").map(Number);
  return `${(lang === "hi" ? HI_MONTH_FULL : EN_MONTH_FULL)[m - 1]} ${y}`;
}

/** 10-digit Indian mobile, tolerating spaces, dashes, +91 and a leading 0. Returns digits or null. */
export function normalizeIndianMobile(input: string): string | null {
  let digits = input.replace(/[\s\-().]/g, "");
  if (digits.startsWith("+91")) digits = digits.slice(3);
  else if (digits.startsWith("91") && digits.length === 12) digits = digits.slice(2);
  else if (digits.startsWith("0") && digits.length === 11) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}
