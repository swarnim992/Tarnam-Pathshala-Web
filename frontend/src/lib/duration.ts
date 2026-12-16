const IST_OFFSET_MS = 330 * 60_000;
const DAY_MS = 86_400_000;

/** Minutes from `startMs` until 23:59 India time on the same (IST) day; at least 1. */
export function minutesToEndOfDayIst(startMs: number): number {
  const ist = startMs + IST_OFFSET_MS;
  const endOfDay = Math.floor(ist / DAY_MS) * DAY_MS + DAY_MS - 60_000;
  return Math.max(1, Math.ceil((endOfDay - ist) / 60_000));
}

/** `datetime-local` value (India time, "YYYY-MM-DDTHH:mm") to an ISO instant, or null when invalid. */
export function istLocalToIso(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(`${value}:00+05:30`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
