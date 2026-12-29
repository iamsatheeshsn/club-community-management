import Link from "next/link";
import { notFound } from "next/navigation";
import { Ban, CalendarRange, Copy, EyeOff, ListChecks, Lock, Pencil, Send, ShieldCheck, Unlock, UserRoundX, Users, Vote } from "lucide-react";
import { InlineAction } from "@/components/form";
import { PollBars, TurnoutRing } from "@/components/poll-bars";
import { Avatar, Card, CardHeader, DL, EmptyState, Notice, PageHeader, StatusPill } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { audienceLabel, audienceOptions } from "@/lib/audience";
import { db } from "@/lib/db";
import { cn, fmtDate, fmtDateTime, todayUTC } from "@/lib/format";
import { OPTION_TONES, PHASE_LABEL, RESULTS_LABEL, pollPhase, tally } from "@/lib/polls";
import { noticeAudience } from "@/lib/push";
import { fileUrl } from "@/lib/storage";
import { thumbUrl } from "@/lib/image-rules";
import { pollAction } from "@/server/polls";

export const metadata = { title: "Poll Results" };

const LETTERS = "ABCDEFGHIJ";

export default async function PollDetailPage({ params }: PageProps<"/o/[slug]/admin/polls/[id]">) {
  const { slug, id } = await params;
  const { org, can } = await requireOrgAdmin(slug, "polls");
  const poll = await db.poll.findFirst({
    where: { id: Number(id) || 0, orgId: org.id },
    include: {
      options: { orderBy: { sortOrder: "asc" } },
      votes: { orderBy: { createdAt: "desc" }, include: { member: { select: { id: true, name: true, membershipCode: true, photoFileId: true } } } },
    },
  });
  if (!poll) notFound();
  const base = `/o/${slug}/admin/polls`;
  const today = todayUTC();
  const phase = pollPhase(poll, today);
  const t = tally(poll.options, poll.votes);
  const [audiences, eligibleIds] = await Promise.all([audienceOptions(org.id), noticeAudience(org.id, poll.audienceType, poll.audienceRefId)]);
  const voted = new Set(poll.votes.map((v) => v.memberId));
  const pendingIds = eligibleIds.filter((m) => !voted.has(m));
  const pending = poll.anonymous || !pendingIds.length ? [] : await db.member.findMany({ where: { id: { in: pendingIds.slice(0, 60) } }, orderBy: { name: "asc" }, select: { id: true, name: true, photoFileId: true } });
  const letter = new Map(poll.options.map((o, i) => [o.id, i]));
  // one row per voter with all their choices
  const voters = new Map<number, { member: (typeof poll.votes)[number]["member"]; at: Date; picks: number[] }>();
  for (const v of poll.votes) {
    const row = voters.get(v.memberId) ?? { member: v.member, at: v.createdAt, picks: [] };
    row.picks.push(v.optionId);
    voters.set(v.memberId, row);
  }
  const act = pollAction.bind(null, slug);
  const winner = phase === "CLOSED" && t.voters ? t.rows.filter((r) => r.leading) : [];

  return (
    <>
      <PageHeader
        title={poll.question}
        icon={Vote}
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1">
              <CalendarRange className="h-3.5 w-3.5" /> {fmtDate(poll.startDate)} – {fmtDate(poll.endDate)}
            </span>
            <span>{PHASE_LABEL[phase]}</span>
            <span>By {poll.createdBy}</span>
          </span>
        }
        back={{ href: base, label: "Polls" }}
        actions={
          <>
            {can("polls:edit") && poll.status === "DRAFT" && (
              <InlineAction action={act} hidden={{ id: poll.id, op: "publish" }} confirm="Publish this poll to members now?" btn="inline-flex h-9 items-center gap-2 rounded-xl bg-white px-3.5 text-sm font-bold text-emerald-700 shadow-sm hover:bg-emerald-50">
                <Send className="h-4 w-4" /> Publish
              </InlineAction>
            )}
            {can("polls:edit") && phase === "LIVE" && (
              <InlineAction action={act} hidden={{ id: poll.id, op: "close" }} confirm="Close this poll now? Members will no longer be able to vote." btn="inline-flex h-9 items-center gap-2 rounded-xl bg-white px-3.5 text-sm font-bold text-amber-700 shadow-sm hover:bg-amber-50">
                <Lock className="h-4 w-4" /> Close Poll
              </InlineAction>
            )}
            {can("polls:edit") && poll.closedAt && poll.endDate >= today && (
              <InlineAction action={act} hidden={{ id: poll.id, op: "reopen" }} confirm="Reopen this poll for voting?" btn="inline-flex h-9 items-center gap-2 rounded-xl bg-white px-3.5 text-sm font-bold text-emerald-700 shadow-sm hover:bg-emerald-50">
                <Unlock className="h-4 w-4" /> Reopen
              </InlineAction>
            )}
            {can("polls:edit") && (
              <Link href={`${base}/${poll.id}/edit`} className="inline-flex h-9 items-center gap-2 rounded-xl bg-white/15 px-3.5 text-sm font-bold text-white ring-1 ring-inset ring-white/25 hover:bg-white/25">
                <Pencil className="h-4 w-4" /> Edit
              </Link>
            )}
            {can("polls:create") && (
              <InlineAction action={act} hidden={{ id: poll.id, op: "duplicate" }} confirm="Create a draft copy of this poll?" btn="inline-flex h-9 items-center gap-2 rounded-xl bg-white/15 px-3 text-sm font-bold text-white ring-1 ring-inset ring-white/25 hover:bg-white/25" title="Duplicate">
                <Copy className="h-4 w-4" />
              </InlineAction>
            )}
            {can("polls:delete") && (
              <InlineAction action={act} hidden={{ id: poll.id, op: "delete" }} confirm="Deactivate this poll? Members will no longer see it. It is kept, with its votes, and you can reactivate it later." btn="inline-flex h-9 items-center gap-2 rounded-xl bg-white/15 px-3 text-sm font-bold text-white ring-1 ring-inset ring-white/25 hover:bg-rose-500" title="Deactivate">
                <Ban className="h-4 w-4" />
              </InlineAction>
            )}
          </>
        }
      />

      {winner.length > 0 && (
        <div className="mb-4 flex items-center gap-3 rounded-2xl border border-amber-200 bg-linear-to-r from-amber-50 via-yellow-50 to-orange-50 p-4 shadow-sm">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-linear-to-br from-amber-400 to-orange-500 text-xl shadow-md shadow-amber-500/30">🏆</span>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700">{winner.length > 1 ? "Tie for first place" : "Final result"}</p>
            <p className="text-base font-extrabold text-amber-950">{winner.map((w) => w.text).join("  ·  ")}</p>
            <p className="text-xs text-amber-800">
              {winner[0].votes} vote{winner[0].votes === 1 ? "" : "s"} · {winner[0].pct}% of voters
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          <Card>
            <CardHeader
              title={
                <span className="flex items-center gap-2">
                  Results <StatusPill status={phase} />
                </span>
              }
              action={
                <span className="text-xs text-muted">
                  {t.voters} voter{t.voters === 1 ? "" : "s"}
                  {poll.multiple ? ` · ${t.total} choices` : ""}
                </span>
              }
            />
            <div className="p-5">
              {poll.description && <p className="mb-4 whitespace-pre-wrap rounded-xl bg-slate-50 p-3 text-sm text-ink">{poll.description}</p>}
              <PollBars rows={t.rows} />
              {poll.multiple && <p className="mt-4 text-[11px] text-muted">Multiple choice{poll.maxChoices ? ` (up to ${poll.maxChoices})` : ""}: percentages are of voters, so they can add up to more than 100%.</p>}
            </div>
          </Card>

          <Card>
            <CardHeader title={poll.anonymous ? "Votes" : `Who voted (${voters.size})`} />
            <div className="p-4">
              {poll.anonymous ? (
                <div className="flex items-center gap-3 rounded-xl bg-violet-50 p-4 text-sm text-violet-900">
                  <UserRoundX className="h-5 w-5 shrink-0 text-violet-600" /> This is an anonymous poll. Only the totals are shown; who voted for what stays private.
                </div>
              ) : voters.size === 0 ? (
                <EmptyState icon={Users} title="No votes yet" text={phase === "DRAFT" ? "Publish the poll so members can vote." : "Votes will appear here as members respond."} />
              ) : (
                <ul className="divide-y divide-line/70">
                  {[...voters.values()].map((v) => (
                    <li key={v.member.id} className="flex items-center gap-3 py-2.5">
                      <Avatar src={thumbUrl(fileUrl(v.member.photoFileId), 36)} name={v.member.name} size={36} />
                      <div className="min-w-0 flex-1">
                        <Link href={`/o/${slug}/admin/members/${v.member.id}`} className="block truncate text-sm font-semibold text-ink hover:text-brand-700">
                          {v.member.name}
                        </Link>
                        <span className="text-[11px] text-muted">
                          {v.member.membershipCode} · {fmtDateTime(v.at)}
                        </span>
                      </div>
                      <div className="flex max-w-[55%] flex-wrap justify-end gap-1">
                        {v.picks
                          .sort((a, b) => (letter.get(a) ?? 0) - (letter.get(b) ?? 0))
                          .map((o) => {
                            const i = letter.get(o) ?? 0;
                            return (
                              <span key={o} className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-slate-50 py-0.5 pl-0.5 pr-2.5 text-xs font-semibold text-ink ring-1 ring-inset ring-line">
                                <span className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-linear-to-br text-[10px] font-extrabold text-white", OPTION_TONES[i % OPTION_TONES.length])}>{LETTERS[i]}</span>
                                <span className="truncate">{poll.options[i]?.text}</span>
                              </span>
                            );
                          })}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="p-5">
            <div className="flex items-center gap-4">
              <TurnoutRing voters={t.voters} eligible={eligibleIds.length} size={112} />
              <div className="space-y-2 text-sm">
                <p>
                  <span className="text-2xl font-extrabold text-navy-900">{t.voters}</span>
                  <span className="text-muted"> voted</span>
                </p>
                <p>
                  <span className="text-lg font-extrabold text-amber-600">{pendingIds.length}</span>
                  <span className="text-muted"> yet to vote</span>
                </p>
                <p className="text-xs text-muted">of {eligibleIds.length} eligible members</p>
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Poll details" />
            <div className="p-4">
              <DL
                cols={1}
                items={[
                  ["Who can vote", audienceLabel(audiences, poll.audienceType, poll.audienceRefId)],
                  [
                    "Choice type",
                    <span key="c" className="inline-flex items-center gap-1">
                      <ListChecks className="h-3.5 w-3.5 text-brand-600" /> {poll.multiple ? `Multiple${poll.maxChoices ? `, up to ${poll.maxChoices}` : ""}` : "Single choice"}
                    </span>,
                  ],
                  [
                    "Results shown",
                    <span key="r" className="inline-flex items-center gap-1">
                      <EyeOff className="h-3.5 w-3.5 text-brand-600" /> {RESULTS_LABEL[poll.results]}
                    </span>,
                  ],
                  [
                    "Privacy",
                    <span key="p" className="inline-flex items-center gap-1">
                      <ShieldCheck className="h-3.5 w-3.5 text-brand-600" /> {poll.anonymous ? "Anonymous" : "Admins can see who voted"}
                    </span>,
                  ],
                  ["Created", `${fmtDateTime(poll.createdAt)} by ${poll.createdBy}`],
                  ...(poll.closedAt ? ([["Closed early", fmtDateTime(poll.closedAt)]] as [string, string][]) : []),
                ]}
              />
            </div>
          </Card>

          {!poll.anonymous && pending.length > 0 && (
            <Card>
              <CardHeader title={`Yet to vote (${pendingIds.length})`} />
              <div className="flex flex-wrap gap-1.5 p-4">
                {pending.map((m) => (
                  <span key={m.id} className="inline-flex items-center gap-1.5 rounded-full bg-slate-50 py-0.5 pl-0.5 pr-2.5 text-xs font-medium text-ink ring-1 ring-inset ring-line">
                    <Avatar src={thumbUrl(fileUrl(m.photoFileId), 20)} name={m.name} size={20} /> {m.name}
                  </span>
                ))}
                {pendingIds.length > pending.length && <span className="px-1 py-0.5 text-xs text-muted">+{pendingIds.length - pending.length} more</span>}
              </div>
            </Card>
          )}
          {phase === "SCHEDULED" && <Notice tone="amber">This poll opens on {fmtDate(poll.startDate)}. Members will see it from that day.</Notice>}
        </div>
      </div>
    </>
  );
}
