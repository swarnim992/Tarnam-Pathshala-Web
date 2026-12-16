/** Wizard progress: step label (already "… – step N of 3") over a thin gradient bar. */
export function StepBar({ label, step }: { label: string; step: 1 | 2 | 3 }) {
  return <div className="w-full">
    <span className="step-label">{label}</span>
    <div className="bar mt-2" role="progressbar" aria-valuemin={1} aria-valuemax={3} aria-valuenow={step} aria-label={label}><i style={{ width: `${(step / 3) * 100}%` }} /></div>
  </div>;
}
