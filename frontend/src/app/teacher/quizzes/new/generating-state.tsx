import { SparkleIcon } from "@/components/icons";
import { StepBar } from "@/components/step-bar";
import { ts } from "@/lib/i18n/staff";
import type { Lang } from "@/lib/i18n/config";

/** Loading UI while questions are generated: sparkle badge, progress line and shimmering question-card skeletons. */
export function GeneratingState({ lang, count }: { lang: Lang; count: number }) {
  const cards = Math.min(3, Math.max(1, count));
  return <div className="flex flex-col gap-5" role="status" aria-live="polite" aria-busy="true">
    <StepBar label={ts(lang, "step1")} step={1} />
    <div className="flex flex-col items-center gap-2.5 pt-1 text-center">
      <span className="gen-badge" aria-hidden="true"><SparkleIcon size={44} /></span>
      <h1 className="mt-6 text-[1.625rem] leading-snug">{ts(lang, "genLesson")}</h1>
      <p className="muted m-0">{ts(lang, "generatingHint")}</p>
    </div>
    <div>
      <div className="mb-2 flex items-center justify-between"><span className="ai-chip"><SparkleIcon size={16} />{ts(lang, "genAiBusy")}</span></div>
      <div className="bar !h-2.5" aria-hidden="true"><i className="sk !h-full !w-3/5" /></div>
    </div>
    {Array.from({ length: cards }, (_, i) => <div key={i} className="card flex flex-col gap-3" style={{ opacity: [1, 0.75, 0.45][i] }} aria-hidden="true">
      <div className="sk h-4 w-[30%]" /><div className="sk h-[22px] w-[92%]" /><div className="sk h-[22px] w-[64%]" /><div className="sk h-11" /><div className="sk h-11" />
    </div>)}
  </div>;
}
