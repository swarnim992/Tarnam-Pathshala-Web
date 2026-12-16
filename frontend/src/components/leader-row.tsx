const COLORS = ["#A8430A", "#9F1239", "#0F766E", "#4C1D95", "#1E40AF", "#166534"];

/** Initials avatar; colour is derived from the name so it stays stable. */
export function Avatar({ name }: { name: string }) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const initials = ((parts[0]?.[0] ?? "?") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.codePointAt(0)!) >>> 0;
  return <span className="av" style={{ background: COLORS[hash % COLORS.length] }} aria-hidden="true">{initials}</span>;
}

/** One leaderboard row: rank medal, avatar, name (+ optional sub line) and score. Rank 1 is gold. */
export function LeaderRow({ rank, name, sub, score, mine = false }: { rank: number; name: string; sub?: string; score: string; mine?: boolean }) {
  const first = rank === 1;
  return <li className="row" style={first ? { background: "linear-gradient(135deg,#FFF6DD,#FBE7B0)", borderColor: "#C9962B" } : mine ? { borderColor: "#E8731A", borderWidth: 2 } : undefined}>
    <span className={`grid size-9 shrink-0 place-items-center rounded-full text-lg font-bold ${first ? "bg-gold text-ink" : "bg-sand text-maroon"}`}>{rank}</span>
    <Avatar name={name} />
    <span className="min-w-0 flex-1"><span className="block text-[1.1875rem] font-bold leading-snug">{name}</span>{sub && <span className="muted block">{sub}</span>}</span>
    <span className="whitespace-nowrap font-[family-name:var(--font-heading)] text-[1.1875rem] font-bold text-maroon">{score}</span>
  </li>;
}
