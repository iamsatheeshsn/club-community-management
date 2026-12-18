/* Poll rules shared by the admin portal and the member app (no server-only imports). */

export type PollPhase = "DRAFT" | "SCHEDULED" | "LIVE" | "CLOSED";

type PollTiming = { status: string; startDate: Date; endDate: Date; closedAt: Date | null };

/** Where a poll is in its life: a draft, published but not open yet, open for voting, or closed. */
export function pollPhase(p: PollTiming, today: Date): PollPhase {
  if (p.status === "DRAFT") return "DRAFT";
  if (p.closedAt || p.endDate < today) return "CLOSED";
  if (p.startDate > today) return "SCHEDULED";
  return "LIVE";
}

export const PHASE_LABEL: Record<PollPhase, string> = { DRAFT: "Draft", SCHEDULED: "Scheduled", LIVE: "Live", CLOSED: "Closed" };

export const RESULTS_LABEL: Record<string, string> = {
  ALWAYS: "Always visible",
  AFTER_VOTE: "After the member votes",
  AFTER_CLOSE: "Only after the poll closes",
};

/** Whether a member may see the results now. */
export function resultsVisible(results: string, phase: PollPhase, voted: boolean) {
  if (phase === "CLOSED") return true;
  if (results === "ALWAYS") return true;
  if (results === "AFTER_VOTE") return voted;
  return false;
}

export type Tally = { id: number; text: string; votes: number; pct: number; leading: boolean }[];

/** Votes and share per option. Percentages are of voters (with multiple choice they can add up to more than 100). */
export function tally(options: { id: number; text: string }[], votes: { optionId: number; memberId: number }[]): { rows: Tally; voters: number; total: number } {
  const voters = new Set(votes.map((v) => v.memberId)).size;
  const counts = new Map<number, number>();
  for (const v of votes) counts.set(v.optionId, (counts.get(v.optionId) ?? 0) + 1);
  const top = Math.max(0, ...options.map((o) => counts.get(o.id) ?? 0));
  const rows = options.map((o) => {
    const n = counts.get(o.id) ?? 0;
    return { id: o.id, text: o.text, votes: n, pct: voters ? Math.round((n / voters) * 100) : 0, leading: n > 0 && n === top };
  });
  return { rows, voters, total: votes.length };
}

/** Bar colours for options, in order. */
export const OPTION_TONES = [
  "from-violet-500 to-indigo-500",
  "from-sky-400 to-blue-600",
  "from-emerald-400 to-teal-500",
  "from-amber-400 to-orange-500",
  "from-rose-400 to-pink-500",
  "from-fuchsia-500 to-purple-600",
  "from-cyan-400 to-sky-600",
  "from-lime-400 to-green-600",
  "from-orange-400 to-red-500",
  "from-slate-400 to-slate-600",
];
