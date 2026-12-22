import Link from "next/link";
import { Ban, BarChart3, CalendarRange, CheckCircle2, Clock, Copy, Lock, Pencil, Plus, Radio, Send, Unlock, Users, Vote } from "lucide-react";
import { DeactivatedBanner, DeactivatedTag, DeactivatedToggle, ReactivateButton, showingDeactivated } from "@/components/deactivated";
import { InlineAction } from "@/components/form";
import { Pagination, Tabs, pageOf, sp } from "@/components/list-tools";
import { PollBars } from "@/components/poll-bars";
import { Card, EmptyState, LinkButton, MiniStat, PageHeader, StatusPill } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { audienceLabel, audienceOptions } from "@/lib/audience";
import { db } from "@/lib/db";
import { ONLY_DEACTIVATED } from "@/lib/deactivate";
import { cn, fmtDate, todayUTC } from "@/lib/format";
import { pollPhase, tally, type PollPhase } from "@/lib/polls";
import { noticeAudience } from "@/lib/push";
import { pollAction } from "@/server/polls";
import type { Prisma } from "@/generated/prisma/client";

export const metadata = { title: "Polls" };

const PHASE_STYLE: Record<PollPhase, string> = {
  LIVE: "from-emerald-400 to-teal-500",
  SCHEDULED: "from-amber-400 to-orange-500",
  CLOSED: "from-slate-400 to-slate-500",
  DRAFT: "from-slate-300 to-slate-400",
};

export default async function PollsPage({ params, searchParams }: PageProps<"/o/[slug]/admin/polls">) {
  const { slug } = await params;
  const q = await searchParams;
  const { org, can } = await requireOrgAdmin(slug, "polls");
  const base = `/o/${slug}/admin/polls`;
  const today = todayUTC();
  const tab = sp(q, "tab") ?? "";
  const search = sp(q, "q") ?? "";
  const off = showingDeactivated(q);

  const closed: Prisma.PollWhereInput = { status: "PUBLISHED", OR: [{ closedAt: { not: null } }, { endDate: { lt: today } }] };
  const live: Prisma.PollWhereInput = { status: "PUBLISHED", closedAt: null, startDate: { lte: today }, endDate: { gte: today } };
  const scheduled: Prisma.PollWhereInput = { status: "PUBLISHED", closedAt: null, startDate: { gt: today } };
  const byTab: Record<string, Prisma.PollWhereInput> = { live, scheduled, closed, draft: { status: "DRAFT" } };
  const where: Prisma.PollWhereInput = { orgId: org.id, ...(byTab[tab] ?? {}), ...(search ? { question: { contains: search } } : {}), ...(off ? ONLY_DEACTIVATED : {}) };
  const { page, size, skip, take } = pageOf(q, 9);
  const [total, polls, counts, totalVotes, audiences, offCount] = await Promise.all([
    db.poll.count({ where }),
    db.poll.findMany({
      where,
      orderBy: [{ startDate: "desc" }, { id: "desc" }],
      skip,
      take,
      include: { options: { orderBy: { sortOrder: "asc" } }, votes: { select: { optionId: true, memberId: true } } },
    }),
    Promise.all([{}, live, scheduled, closed, { status: "DRAFT" as const }].map((w) => db.poll.count({ where: { orgId: org.id, ...w } }))),
    db.pollVote.findMany({ where: { poll: { orgId: org.id } }, select: { pollId: true, memberId: true }, distinct: ["pollId", "memberId"] }),
    audienceOptions(org.id),
    db.poll.count({ where: { orgId: org.id, ...ONLY_DEACTIVATED } }),
  ]);
  const [all, liveN, schedN, closedN, draftN] = counts;
  // how many members each listed poll is addressed to (turnout)
  const eligibleBy = new Map<string, number>();
  for (const p of polls) {
    const key = `${p.audienceType}:${p.audienceRefId ?? ""}`;
    if (!eligibleBy.has(key)) eligibleBy.set(key, (await noticeAudience(org.id, p.audienceType, p.audienceRefId)).length);
  }
  const act = pollAction.bind(null, slug);
  const tabHref = (t: string) => {
    const s = new URLSearchParams();
    if (t) s.set("tab", t);
    if (search) s.set("q", search);
    if (off) s.set("deactivated", "1");
    return s.toString() ? `${base}?${s}` : base;
  };

  return (
    <>
      <PageHeader
        title="Polls"
        icon={Vote}
        subtitle="Ask members, gather opinions and decide together."
        actions={
          can("polls:create") && (
            <LinkButton href={`${base}/new`}>
              <Plus className="h-4 w-4" /> Create Poll
            </LinkButton>
          )
        }
      >
        <Tabs
          items={[
            { href: tabHref(""), label: "All", active: !tab, count: off ? undefined : all },
            { href: tabHref("live"), label: "Live", active: tab === "live", count: off ? undefined : liveN },
            { href: tabHref("scheduled"), label: "Scheduled", active: tab === "scheduled", count: off ? undefined : schedN },
            { href: tabHref("closed"), label: "Closed", active: tab === "closed", count: off ? undefined : closedN },
            { href: tabHref("draft"), label: "Drafts", active: tab === "draft", count: off ? undefined : draftN },
          ]}
        />
      </PageHeader>

      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MiniStat icon={Radio} tone="green" label="Live Now" value={liveN} sub="open for voting" />
        <MiniStat icon={Clock} tone="amber" label="Scheduled" value={schedN} sub="opening soon" />
        <MiniStat icon={CheckCircle2} tone="violet" label="Closed" value={closedN} sub="final results" />
        <MiniStat icon={Users} tone="blue" label="Votes Cast" value={totalVotes.length} sub="member responses, all polls" />
      </div>

      <form action={base} className="mb-4 flex gap-2">
        {tab && <input type="hidden" name="tab" value={tab} />}
        {off && <input type="hidden" name="deactivated" value="1" />}
        <input name="q" defaultValue={search} placeholder="Search polls by question…" className="h-10 w-full max-w-md rounded-xl border border-line bg-white px-3 text-sm shadow-sm focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100" />
        <button className="rounded-xl bg-navy-900 px-4 text-sm font-semibold text-white">Search</button>
        {can("polls:delete") && <DeactivatedToggle base={base} showing={off} count={offCount} className="ml-auto h-10" />}
      </form>
      {off && (
        <div className="-mx-4 -mt-4 mb-4">
          <DeactivatedBanner what="polls" base={base} />
        </div>
      )}

      {polls.length === 0 ? (
        <Card className="p-6">
          <EmptyState
            icon={Vote}
            title={off ? "No deactivated polls" : search || tab ? "No polls match" : "No polls yet"}
            text={search || tab ? "Try another tab or search." : off ? undefined : "Create your first poll to hear what members think."}
            action={
              can("polls:create") && !off && !search && !tab ? (
                <LinkButton href={`${base}/new`}>
                  <Plus className="h-4 w-4" /> Create Poll
                </LinkButton>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {polls.map((p) => {
            const phase = pollPhase(p, today);
            const t = tally(p.options, p.votes);
            const eligible = eligibleBy.get(`${p.audienceType}:${p.audienceRefId ?? ""}`) ?? 0;
            const turnout = eligible ? Math.min(100, Math.round((t.voters / eligible) * 100)) : 0;
            const top = [...t.rows].sort((a, b) => b.votes - a.votes).slice(0, 3);
            return (
              <Card key={p.id} className="group relative flex flex-col overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lg">
                <div className={cn("h-1.5 bg-gradient-to-r", PHASE_STYLE[phase])} />
                <div className="flex flex-1 flex-col p-4">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    {off ? <DeactivatedTag at={p.deactivatedAt} /> : <StatusPill status={phase} />}
                    <span className="flex items-center gap-1 text-[11px] text-muted">
                      <CalendarRange className="h-3.5 w-3.5" /> {fmtDate(p.startDate)} – {fmtDate(p.endDate)}
                    </span>
                  </div>
                  {off ? (
                    <p className="line-clamp-2 text-[15px] font-extrabold leading-snug text-muted">{p.question}</p>
                  ) : (
                    <Link href={`${base}/${p.id}`} className="line-clamp-2 text-[15px] font-extrabold leading-snug text-navy-900 hover:text-brand-700">
                      {p.question}
                    </Link>
                  )}
                  <div className="mt-1 flex flex-wrap gap-1.5 text-[11px]">
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-slate-600">{p.multiple ? "Multiple choice" : "Single choice"}</span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-slate-600">{audienceLabel(audiences, p.audienceType, p.audienceRefId)}</span>
                    {p.anonymous && <span className="rounded-full bg-violet-50 px-2 py-0.5 font-semibold text-violet-700">Anonymous</span>}
                  </div>
                  <div className="mt-3 flex-1">
                    {t.voters ? <PollBars rows={top} compact /> : <p className="rounded-xl bg-slate-50 px-3 py-4 text-center text-xs text-muted">{phase === "DRAFT" ? `${p.options.length} options · not published yet` : "No votes yet"}</p>}
                    {t.voters > 0 && p.options.length > 3 && <p className="mt-1.5 text-[11px] text-muted">+{p.options.length - 3} more options</p>}
                  </div>
                  <div className="mt-3 flex items-center gap-3 border-t border-line/70 pt-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between text-[11px]">
                        <span className="font-semibold text-ink">
                          {t.voters} of {eligible} voted
                        </span>
                        <span className="font-bold text-brand-700">{turnout}%</span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                        <div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-blue-500" style={{ width: `${turnout}%` }} />
                      </div>
                    </div>
                    {off ? (
                      can("polls:delete") && (
                        <div className="shrink-0">
                          <ReactivateButton slug={slug} kind="poll" id={p.id} />
                        </div>
                      )
                    ) : (
                    <div className="flex shrink-0 gap-0.5">
                      <Link href={`${base}/${p.id}`} className="rounded-lg p-2 text-brand-600 hover:bg-brand-50" title="View results">
                        <BarChart3 className="h-4 w-4" />
                      </Link>
                      {can("polls:edit") && p.status === "DRAFT" && (
                        <InlineAction action={act} hidden={{ id: p.id, op: "publish" }} confirm="Publish this poll to members now?">
                          <button className="rounded-lg p-2 text-emerald-600 hover:bg-emerald-50" title="Publish">
                            <Send className="h-4 w-4" />
                          </button>
                        </InlineAction>
                      )}
                      {can("polls:edit") && phase === "LIVE" && (
                        <InlineAction action={act} hidden={{ id: p.id, op: "close" }} confirm="Close this poll now? Members will no longer be able to vote.">
                          <button className="rounded-lg p-2 text-amber-600 hover:bg-amber-50" title="Close poll">
                            <Lock className="h-4 w-4" />
                          </button>
                        </InlineAction>
                      )}
                      {can("polls:edit") && p.closedAt && p.endDate >= today && (
                        <InlineAction action={act} hidden={{ id: p.id, op: "reopen" }} confirm="Reopen this poll for voting?">
                          <button className="rounded-lg p-2 text-emerald-600 hover:bg-emerald-50" title="Reopen">
                            <Unlock className="h-4 w-4" />
                          </button>
                        </InlineAction>
                      )}
                      {can("polls:edit") && (
                        <Link href={`${base}/${p.id}/edit`} className="rounded-lg p-2 text-muted hover:bg-slate-100" title="Edit">
                          <Pencil className="h-4 w-4" />
                        </Link>
                      )}
                      {can("polls:create") && (
                        <InlineAction action={act} hidden={{ id: p.id, op: "duplicate" }} confirm={`Create a draft copy of “${p.question}”?`}>
                          <button className="rounded-lg p-2 text-muted hover:bg-slate-100" title="Duplicate as draft">
                            <Copy className="h-4 w-4" />
                          </button>
                        </InlineAction>
                      )}
                      {can("polls:delete") && (
                        <InlineAction action={act} hidden={{ id: p.id, op: "delete" }} confirm={`Deactivate the poll “${p.question}”? Members will no longer see it. It is kept, with its votes, and you can reactivate it later.`}>
                          <button className="rounded-lg p-2 text-rose-600 hover:bg-rose-50" title="Deactivate">
                            <Ban className="h-4 w-4" />
                          </button>
                        </InlineAction>
                      )}
                    </div>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
      {total > size && (
        <Card className="mt-4">
          <Pagination base={base} params={q} total={total} page={page} size={size} noun="polls" />
        </Card>
      )}
    </>
  );
}
