import Link from "next/link";
import { CalendarDays, ChevronRight, Clock, MapPin } from "lucide-react";
import { MobileTitle } from "@/components/mobile-shell";
import { NewDot } from "@/components/new-content";
import { Tabs, sp, Pagination, paginate } from "@/components/list-tools";
import { StatusPill } from "@/components/ui";
import { requireMember } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { fmtDate, fmtTime, todayUTC } from "@/lib/format";
import { memberCommitteeIds, resolutionVisible } from "@/lib/member-data";

export const metadata = { title: "Meetings" };

export default async function MemberMeetings({ params, searchParams }: PageProps<"/o/[slug]/app/meetings">) {
  const { slug } = await params;
  const q = await searchParams;
  const { org, member } = await requireMember(slug);
  const base = `/o/${slug}/app/meetings`;
  const today = todayUTC();
  const tab = sp(q, "tab") ?? "upcoming";

  if (tab === "resolutions") {
    const [mine, meetings] = await Promise.all([
      memberCommitteeIds(member.id),
      db.meeting.findMany({
        where: { orgId: org.id, status: "COMPLETED", agendas: { some: { resolution: { not: null } } } },
        include: { committee: true, agendas: { where: { resolution: { not: null } }, orderBy: { seq: "asc" } }, invitees: { where: { memberId: member.id }, select: { id: true } } },
        orderBy: { date: "desc" },
        take: 30,
      }),
    ]);
    const list = meetings
      .map((m) => ({ m, items: m.agendas.filter((a) => resolutionVisible(a.visibility, m.committeeId, mine, m.invitees.length > 0)) }))
      .filter((x) => x.items.length);
    const pgList = paginate(list, q, 6);
  return (
      <>
        <MobileTitle title="Meetings" back={`/o/${slug}/app`}>
          <MeetingTabs base={base} tab={tab} />
        </MobileTitle>
        <div className="space-y-3">
          {list.length === 0 && <p className="rounded-2xl bg-white p-5 text-center text-sm text-muted">No resolutions shared with you yet.</p>}
          {pgList.items.map(({ m, items }) => (
            <div key={m.id} className="rounded-2xl bg-white p-3 shadow-card ring-1 ring-line/50">
              <div className="text-xs font-semibold uppercase tracking-wide text-brand-600">{m.committee?.name ?? "General Body"}</div>
              <div className="font-semibold text-navy-900">{m.title}</div>
              <div className="text-xs text-muted">{fmtDate(m.date)}</div>
              <ol className="mt-3 space-y-2">
                {items.map((a) => (
                  <li key={a.id} className="rounded-xl bg-emerald-50/70 p-3 text-sm">
                    <div className="font-semibold">{a.title}</div>
                    <p className="mt-0.5 whitespace-pre-line text-ink">{a.resolution}</p>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      <Pagination compact base={`/o/${slug}/app/meetings`} params={q} total={pgList.total} page={pgList.page} size={pgList.size} noun="meetings" />
      </>
    );
  }

  const invites = await db.meetingInvitee.findMany({
    where: { memberId: member.id, meeting: { orgId: org.id, ...(tab === "past" ? { OR: [{ date: { lt: today } }, { status: { not: "SCHEDULED" } }] } : { date: { gte: today }, status: "SCHEDULED" }) } },
    include: { meeting: { include: { committee: true } } },
    orderBy: { meeting: { date: tab === "past" ? "desc" : "asc" } },
    take: 50,
  });
  const pgInvites = paginate(invites, q, 6);
  return (
    <>
      <MobileTitle title="Meetings" back={`/o/${slug}/app`}>
        <MeetingTabs base={base} tab={tab} />
      </MobileTitle>
      <div className="space-y-3">
        {invites.length === 0 && <p className="rounded-2xl bg-white p-5 text-center text-sm text-muted">No meetings here.</p>}
        {pgInvites.items.map(({ meeting: m, ...i }) => (
          <Link key={i.id} href={`${base}/${m.id}`} className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-card ring-1 ring-line/50">
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-brand-600">{m.committee?.name ?? "General Body"}</div>
              <div className="font-semibold text-navy-900">
                <NewDot show={!i.viewedAt && tab !== "past"} />
                {m.title}
              </div>
              <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-muted">
                <span className="flex items-center gap-1">
                  <CalendarDays className="h-3.5 w-3.5" /> {fmtDate(m.date)}
                </span>
                {m.startTime && (
                  <span className="flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" /> {fmtTime(m.startTime)}
                  </span>
                )}
                <span className="flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" /> {m.venue}
                </span>
              </div>
              <div className="mt-2">
                {m.status !== "SCHEDULED" ? (
                  <StatusPill status={m.status} />
                ) : i.response ? (
                  <StatusPill status={i.response} />
                ) : m.responseMode === "NONE" ? null : (
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-700">Response needed</span>
                )}
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-muted" />
          </Link>
        ))}
      </div>
      <Pagination compact base={`/o/${slug}/app/meetings`} params={q} total={pgInvites.total} page={pgInvites.page} size={pgInvites.size} noun="meetings" />
    </>
  );
}

function MeetingTabs({ base, tab }: { base: string; tab: string }) {
  return (
    <Tabs
      items={[
        { href: base, label: "Upcoming", active: tab === "upcoming" },
        { href: `${base}?tab=past`, label: "Past", active: tab === "past" },
        { href: `${base}?tab=resolutions`, label: "Resolutions", active: tab === "resolutions" },
      ]}
    />
  );
}
