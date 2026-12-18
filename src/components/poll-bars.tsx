import { Check, Crown } from "lucide-react";
import { cn } from "@/lib/format";
import { OPTION_TONES, type Tally } from "@/lib/polls";

const LETTERS = "ABCDEFGHIJ";

/** Result bars for a poll: letter badge, option, votes and share, with the leading option crowned. */
export function PollBars({ rows, mine, compact, showCrown = true }: { rows: Tally; mine?: number[]; compact?: boolean; showCrown?: boolean }) {
  return (
    <ul className={compact ? "space-y-2" : "space-y-3"}>
      {rows.map((r, i) => {
        const picked = mine?.includes(r.id);
        return (
          <li key={r.id}>
            <div className="mb-1 flex items-center gap-2">
              <span className={cn("flex shrink-0 items-center justify-center rounded-lg bg-gradient-to-br font-extrabold text-white shadow-sm", OPTION_TONES[i % OPTION_TONES.length], compact ? "h-5 w-5 text-[10px]" : "h-7 w-7 text-xs")}>{LETTERS[i]}</span>
              <span className={cn("min-w-0 flex-1 [overflow-wrap:anywhere] font-semibold text-ink", compact ? "truncate text-xs" : "text-sm")}>{r.text}</span>
              {picked && (
                <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                  <Check className="h-3 w-3" /> Your vote
                </span>
              )}
              {showCrown && r.leading && <Crown className={cn("shrink-0 text-amber-500", compact ? "h-3.5 w-3.5" : "h-4 w-4")} aria-label="Leading" />}
              <span className={cn("shrink-0 text-right tabular-nums", compact ? "w-16 text-[11px]" : "w-24 text-xs")}>
                <span className="font-extrabold text-navy-900">{r.pct}%</span>
                <span className="text-muted"> · {r.votes}</span>
              </span>
            </div>
            <div className={cn("overflow-hidden rounded-full bg-slate-100", compact ? "h-1.5" : "h-2.5")}>
              <div className={cn("h-full rounded-full bg-gradient-to-r transition-[width] duration-700", OPTION_TONES[i % OPTION_TONES.length])} style={{ width: `${Math.max(r.pct, r.votes ? 3 : 0)}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** A circular turnout gauge (voters out of eligible members). */
export function TurnoutRing({ voters, eligible, size = 120 }: { voters: number; eligible: number; size?: number }) {
  const pct = eligible ? Math.min(100, Math.round((voters / eligible) * 100)) : 0;
  const r = 42;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
        <defs>
          <linearGradient id="turnout" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#8b5cf6" />
            <stop offset="100%" stopColor="#3b82f6" />
          </linearGradient>
        </defs>
        <circle cx="50" cy="50" r={r} fill="none" stroke="#eef0f7" strokeWidth="10" />
        <circle cx="50" cy="50" r={r} fill="none" stroke="url(#turnout)" strokeWidth="10" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c - (c * pct) / 100} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-extrabold text-navy-900">{pct}%</span>
        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted">turnout</span>
      </div>
    </div>
  );
}
