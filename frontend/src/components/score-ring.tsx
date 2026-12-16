/** Large circular score ring; the arc is the score share. */
export function ScoreRing({ score, total, label }: { score: number; total: number; label: string }) {
  const r = 78, c = 2 * Math.PI * r;
  const frac = total > 0 ? Math.min(1, Math.max(0, score / total)) : 0;
  return <span className="ring-wrap" style={{ width: 200, height: 200 }} role="img" aria-label={label}>
    <svg width="200" height="200" viewBox="0 0 200 200" aria-hidden="true" focusable="false">
      <defs><linearGradient id="score-ring" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#E8731A" /><stop offset="1" stopColor="#D9485F" /></linearGradient></defs>
      <circle cx="100" cy="100" r={r} fill="none" stroke="#F3E6D6" strokeWidth="16" />
      <circle cx="100" cy="100" r={r} fill="none" stroke="url(#score-ring)" strokeWidth="16" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - frac)} transform="rotate(-90 100 100)" />
    </svg>
    <span className="ring-num" style={{ fontSize: "3rem" }} aria-hidden="true">{score}/{total}</span>
  </span>;
}
