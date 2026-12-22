import { notFound } from "next/navigation";
import { CalendarRange, EyeOff, Lock, ShieldCheck, Users } from "lucide-react";
import { MobileTitle } from "@/components/mobile-shell";
import { PollBars } from "@/components/poll-bars";
import { requireMember } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { fmtDate, todayUTC } from "@/lib/format";
import { pollWhere } from "@/lib/member-data";
import { pollPhase, resultsVisible, tally } from "@/lib/polls";
import { votePoll } from "@/server/polls";
import { VoteForm } from "../vote-form";

export const metadata = { title: "Poll" };

export default async function MemberPoll({ params }: PageProps<"/o/[slug]/app/polls/[id]">) {
  const { slug, id } = await params;
  const { org, member } = await requireMember(slug);
  const poll = await db.poll.findFirst({
    where: { id: Number(id) || 0, ...(await pollWhere(org.id, member)) },
    include: { options: { orderBy: { sortOrder: "asc" } }, votes: { select: { optionId: true, memberId: true } } },
  });
  if (!poll) notFound();
  const today = todayUTC();
  const phase = pollPhase(poll, today);
  const mine = poll.votes.filter((v) => v.memberId === member.id).map((v) => v.optionId);
  const voted = mine.length > 0;
  const t = tally(poll.options, poll.votes);
  const show = resultsVisible(poll.results, phase, voted);

  return (
    <>
      <MobileTitle title="Poll" back={`/o/${slug}/app/polls`} subtitle={phase === "LIVE" ? `Open until ${fmtDate(poll.endDate)}` : `Closed ${fmtDate(poll.closedAt ?? poll.endDate)}`} />
      <div className="space-y-3">
        <div className="relative overflow-hidden rounded-[24px] bg-gradient-to-br from-violet-600 via-indigo-600 to-blue-600 p-4 text-white shadow-xl shadow-indigo-900/20">
          <span className="glow-orb -right-10 -top-10 h-32 w-32 bg-fuchsia-400/40" />
          <div className="relative">
            <h1 className="text-lg font-extrabold leading-snug [overflow-wrap:anywhere]">{poll.question}</h1>
            {poll.description && <p className="mt-2 whitespace-pre-wrap text-[13px] text-white/85">{poll.description}</p>}
            <div className="mt-3 flex flex-wrap gap-1.5 text-[10px] font-bold">
              <span className="flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 ring-1 ring-inset ring-white/20">
                <CalendarRange className="h-3 w-3" /> {fmtDate(poll.startDate)} – {fmtDate(poll.endDate)}
              </span>
              <span className="flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 ring-1 ring-inset ring-white/20">
                <Users className="h-3 w-3" /> {t.voters} voted
              </span>
              {poll.anonymous && (
                <span className="flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 ring-1 ring-inset ring-white/20">
                  <ShieldCheck className="h-3 w-3" /> Anonymous
                </span>
              )}
            </div>
          </div>
        </div>

        {phase === "CLOSED" && !voted && (
          <p role="status" className="flex items-center gap-2 rounded-2xl bg-amber-50 p-3 text-xs font-semibold text-amber-800 ring-1 ring-amber-100">
            <Lock className="h-4 w-4 shrink-0" /> Voting has closed for this poll, so votes can no longer be sent.
          </p>
        )}

        {phase === "LIVE" && (
          <div className="rounded-2xl bg-white/70 p-3 shadow-card ring-1 ring-line/50 backdrop-blur">
            {voted && <p className="mb-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">✓ You have voted. You can change your choice until the poll closes.</p>}
            <VoteForm action={votePoll.bind(null, slug, poll.id)} options={poll.options.map((o) => ({ id: o.id, text: o.text }))} multiple={poll.multiple} max={poll.maxChoices} mine={mine} />
          </div>
        )}

        <section className="rounded-2xl bg-white p-4 shadow-card ring-1 ring-line/50">
          <h2 className="mb-3 flex items-center justify-between text-sm font-extrabold text-navy-900">
            {phase === "CLOSED" ? "Final results" : "Results so far"}
            {show && <span className="text-[11px] font-semibold text-muted">{t.voters} voter{t.voters === 1 ? "" : "s"}</span>}
          </h2>
          {show ? (
            t.voters ? (
              <PollBars rows={t.rows} mine={mine} />
            ) : (
              <p className="text-sm text-muted">{phase === "CLOSED" ? "No one voted in this poll." : "No votes yet. Be the first!"}</p>
            )
          ) : (
            <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3 text-xs text-muted">
              {poll.results === "AFTER_CLOSE" ? <Lock className="h-5 w-5 shrink-0 text-slate-400" /> : <EyeOff className="h-5 w-5 shrink-0 text-slate-400" />}
              {poll.results === "AFTER_CLOSE" ? `Results will be shown when the poll closes on ${fmtDate(poll.endDate)}.` : "Vote to see how others voted."}
            </div>
          )}
          {poll.multiple && show && t.voters > 0 && <p className="mt-3 text-[10px] text-muted">Members could choose more than one option, so percentages can add up to more than 100%.</p>}
        </section>
      </div>
    </>
  );
}
