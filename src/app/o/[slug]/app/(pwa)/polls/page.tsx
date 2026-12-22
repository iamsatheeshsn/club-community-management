import Link from "next/link";
import { CheckCircle2, ChevronRight, Clock, Lock, Users, Vote } from "lucide-react";
import { MobileTitle } from "@/components/mobile-shell";
import { NewDot } from "@/components/new-content";
import { Tabs, sp } from "@/components/list-tools";
import { PollBars } from "@/components/poll-bars";
import { requireMember } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { cn, fmtDate, todayUTC } from "@/lib/format";
import { pollWhere } from "@/lib/member-data";
import { newIds } from "@/lib/new-content";
import { pollPhase, resultsVisible, tally } from "@/lib/polls";

export const metadata = { title: "Polls" };

function closesIn(end: Date, today: Date) {
  const days = Math.round((end.getTime() - today.getTime()) / 86400000);
  return days <= 0 ? "Closes today" : days === 1 ? "Closes tomorrow" : `${days} days left`;
}

export default async function MemberPolls({ params, searchParams }: PageProps<"/o/[slug]/app/polls">) {
  const { slug } = await params;
  const q = await searchParams;
  const { org, member } = await requireMember(slug);
  const base = `/o/${slug}/app/polls`;
  const today = todayUTC();
  const tab = sp(q, "tab") === "closed" ? "closed" : "live";
  const polls = await db.poll.findMany({
    where: await pollWhere(org.id, member),
    orderBy: [{ endDate: "asc" }, { id: "desc" }],
    include: { options: { orderBy: { sortOrder: "asc" } }, votes: { select: { optionId: true, memberId: true } } },
    take: 100,
  });
  const live = polls.filter((p) => pollPhase(p, today) === "LIVE");
  const closed = polls.filter((p) => pollPhase(p, today) === "CLOSED").sort((a, b) => b.endDate.getTime() - a.endDate.getTime());
  const list = tab === "live" ? live : closed;
  const fresh = await newIds("polls", member);
  const toVote = live.filter((p) => !p.votes.some((v) => v.memberId === member.id)).length;

  return (
    <>
      <MobileTitle title="Polls" subtitle={toVote ? `${toVote} waiting for your vote` : "Have your say"}>
        <Tabs
          items={[
            { href: base, label: "Open", active: tab === "live", count: live.length },
            { href: `${base}?tab=closed`, label: "Results", active: tab === "closed", count: closed.length },
          ]}
        />
      </MobileTitle>
      <div className="space-y-3">
        {list.length === 0 && (
          <div className="flex flex-col items-center gap-2 rounded-2xl bg-white p-8 text-center text-sm text-muted shadow-card">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-100 to-indigo-100 text-violet-600">
              <Vote className="h-6 w-6" />
            </span>
            {tab === "live" ? "No open polls right now. We'll let you know when there's a new one." : "No closed polls yet."}
          </div>
        )}
        {list.map((p) => {
          const voted = p.votes.some((v) => v.memberId === member.id);
          const phase = pollPhase(p, today);
          const t = tally(p.options, p.votes);
          const show = resultsVisible(p.results, phase, voted);
          const mine = p.votes.filter((v) => v.memberId === member.id).map((v) => v.optionId);
          const top = [...t.rows].sort((a, b) => b.votes - a.votes).slice(0, 2);
          return (
            <Link key={p.id} href={`${base}/${p.id}`} className="block overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-line/50 transition active:scale-[0.98]">
              <div className={cn("flex items-center justify-between px-3.5 py-2 text-[11px] font-bold", phase === "LIVE" ? (voted ? "bg-emerald-50 text-emerald-700" : "bg-gradient-to-r from-violet-600 to-indigo-600 text-white") : "bg-slate-100 text-slate-600")}>
                <span className="flex items-center gap-1">
                  {phase === "LIVE" ? voted ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Vote className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                  {phase === "LIVE" ? (voted ? "You voted" : "Vote now") : `Closed ${fmtDate(p.closedAt ?? p.endDate)}`}
                </span>
                {phase === "LIVE" && (
                  <span className="flex items-center gap-1 opacity-90">
                    <Clock className="h-3 w-3" /> {closesIn(p.endDate, today)}
                  </span>
                )}
              </div>
              <div className="p-3.5">
                <div className="flex items-start gap-2">
                  <h3 className="flex-1 text-[15px] font-extrabold leading-snug text-navy-900 [overflow-wrap:anywhere]"><NewDot show={fresh.has(p.id)} />{p.question}</h3>
                  <ChevronRight className="mt-0.5 h-5 w-5 shrink-0 text-slate-300" />
                </div>
                <p className="mt-1 flex items-center gap-2 text-[11px] text-muted">
                  <span>{p.options.length} options</span>·<span>{p.multiple ? "Multiple choice" : "Single choice"}</span>·
                  <span className="flex items-center gap-0.5">
                    <Users className="h-3 w-3" /> {t.voters} voted
                  </span>
                </p>
                {show && t.voters > 0 && (
                  <div className="mt-3">
                    <PollBars rows={top} mine={mine} compact />
                  </div>
                )}
              </div>
            </Link>
          );
        })}
      </div>
    </>
  );
}
