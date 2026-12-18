"use client";

import { ts } from "@/lib/i18n/staff";
import { isoToIstLocal } from "@/lib/duration";
import type { Lang } from "@/lib/i18n/config";

export type Choice = "10" | "15" | "30" | "day" | "manual";
export type Timing = { when: "now" | "pick"; pickedAt: string; choice: Choice };
export type DurationInput = { kind: "minutes"; value: number } | { kind: "wholeDay" } | { kind: "manual" };

const PRESETS = new Set([10, 15, 30]);

/** The chips' starting state from saved timing; defaults (now, 15 minutes) when nothing is saved. */
export function initialTiming(saved: { starts_at: string | null; duration_minutes: number | null; closes_end_of_day: boolean }): Timing {
  const future = saved.starts_at !== null && new Date(saved.starts_at).getTime() > Date.now();
  const anySaved = saved.starts_at !== null || saved.duration_minutes !== null || saved.closes_end_of_day;
  const choice: Choice = saved.closes_end_of_day ? "day"
    : saved.duration_minutes !== null && PRESETS.has(saved.duration_minutes) ? (String(saved.duration_minutes) as Choice)
    : saved.duration_minutes === null && anySaved ? "manual" : "15";
  return { when: future ? "pick" : "now", pickedAt: future ? isoToIstLocal(saved.starts_at as string) : "", choice };
}

export function durationInput(choice: Choice): DurationInput {
  return choice === "manual" ? { kind: "manual" } : choice === "day" ? { kind: "wholeDay" } : { kind: "minutes", value: Number(choice) };
}

function Chip({ checked, onClick, label }: { checked: boolean; onClick: () => void; label: string }) {
  return <button type="button" role="radio" aria-checked={checked} className="chip" aria-current={checked ? "true" : undefined} onClick={onClick}>{label}</button>;
}

/**
 * "When to start" and "Duration" chips. With `closeOnly` (a quiz that is already open) only the
 * closing choice shows, and minute choices count from now.
 */
export function TimingFields({ lang, value, onChange, closeOnly = false }: { lang: Lang; value: Timing; onChange: (next: Timing) => void; closeOnly?: boolean }) {
  const set = (patch: Partial<Timing>) => onChange({ ...value, ...patch });
  const minutes = (n: string) => closeOnly ? `${n} ${ts(lang, "minutes")} ${ts(lang, "fromNow")}` : `${n} ${ts(lang, "minutes")}`;
  const durations: { id: Choice; label: string }[] = [
    { id: "10", label: minutes("10") },
    { id: "15", label: minutes("15") },
    { id: "30", label: minutes("30") },
    { id: "day", label: ts(lang, "wholeDay") },
    { id: "manual", label: ts(lang, "iWillEnd") },
  ];
  return <>
    {!closeOnly && <section><h2 className="sh mb-2">{ts(lang, "whenStart")}</h2>
      <div className="flex flex-wrap gap-2" role="radiogroup">
        <Chip checked={value.when === "now"} onClick={() => set({ when: "now" })} label={ts(lang, "now")} />
        <Chip checked={value.when === "pick"} onClick={() => set({ when: "pick" })} label={ts(lang, "pickTime")} />
      </div>
      {value.when === "pick" && <label className="field-label mt-3">{ts(lang, "dateTime")}<input type="datetime-local" className="field" value={value.pickedAt} onChange={(event) => set({ pickedAt: event.target.value })} /></label>}
    </section>}
    <section><h2 className="sh mb-2">{ts(lang, closeOnly ? "closeWhen" : "duration")}</h2>
      <div className="flex flex-wrap gap-2" role="radiogroup">
        {durations.map((item) => <Chip key={item.id} checked={value.choice === item.id} onClick={() => set({ choice: item.id })} label={item.label} />)}
      </div>
    </section>
  </>;
}
