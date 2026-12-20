const IST_OFFSET_MS = 330 * 60_000;

/** `datetime-local` value (India time, "YYYY-MM-DDTHH:mm") to an ISO instant, or null when invalid. */
export function istLocalToIso(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(`${value}:00+05:30`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** ISO instant to a `datetime-local` value in India time ("YYYY-MM-DDTHH:mm"). */
export function isoToIstLocal(iso: string): string {
  return new Date(new Date(iso).getTime() + IST_OFFSET_MS).toISOString().slice(0, 16);
}
