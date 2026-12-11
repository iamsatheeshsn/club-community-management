import Link from "next/link";
import { CalendarClock, ChevronDown, Clock, MapPin, Pencil, Plus, Trash2, Users } from "lucide-react";
import { InlineAction } from "@/components/form";
import { Tabs, Pagination, paginate } from "@/components/list-tools";
import { Avatar, Card, CardHeader, EmptyState, IconTile, LinkButton, PageHeader, Pill } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { fmtDate, fmtTime, todayUTC } from "@/lib/format";
import { fileUrl } from "@/lib/storage";
import { deleteCommittee } from "@/server/committees";

export const metadata = { title: "Committees" };

export default async function CommitteesPage({ params, searchParams }: PageProps<"/o/[slug]/admin/committees">) {
  const { slug } = await params;
  const q = await searchParams;
  const { org, can } = await requireOrgAdmin(slug);
  const base = `/o/${slug}/admin`;
  const today = todayUTC();
  const [committees, upcoming] = await Promise.all([
    db.committee.findMany({
      where: { orgId: org.id },
      include: { members: { include: { member: true }, orderBy: { id: "asc" } }, _count: { select: { meetings: true } } },
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
    }),
    db.meeting.findMany({ where: { orgId: org.id, status: "SCHEDULED", date: { gte: today } }, include: { committee: true, _count: { select: { invitees: true } } }, orderBy: [{ date: "asc" }, { startTime: "asc" }], take: 4 }),
  ]);
  const write = can("committees:write");
  const pg = paginate(committees, q, 6);

  return (
    <>
      <PageHeader
        title="Committees & Meetings"
        subtitle="Manage committees, their members and meetings."
        actions={
          write && (
            <LinkButton href={`${base}/committees/new`}>
              <Plus className="h-4 w-4" /> Add Committee
            </LinkButton>
          )
        }>
        <Tabs
          items={[
            { href: `${base}/committees`, label: "Committees", active: true, count: committees.length },
            { href: `${base}/meetings`, label: "Meetings", active: false },
          ]}
        />
      </PageHeader>
      <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          {committees.length === 0 && (
            <Card>
              <EmptyState icon={Users} title="No committees yet" text="Create committees like Executive, Sports or Cultural and add members with designations." />
            </Card>
          )}
          {pg.items.map((c, idx) => {
            const active = c.isActive && c.toDate >= today;
            return (
              <Card key={c.id} className="overflow-hidden">
                <details open={idx < 2} className="group">
                  <summary className="flex cursor-pointer list-none items-center gap-4 p-4">
                    <IconTile icon={Users} tone={(["blue", "violet", "green", "amber", "rose", "sky"] as const)[idx % 6]} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold">{c.name}</h3>
                        <Pill tone={active ? "green" : "slate"}>{active ? "Active" : "Inactive"}</Pill>
                      </div>
                      <p className="text-xs text-muted">
                        {fmtDate(c.fromDate)} – {fmtDate(c.toDate)} · {c.members.length} members · {c._count.meetings} meetings
                      </p>
                    </div>
                    <div className="hidden -space-x-2 sm:flex">
                      {c.members.slice(0, 5).map((m) => (
                        <Avatar key={m.id} src={fileUrl(m.member.photoFileId)} name={m.member.name} size={32} className="ring-2 ring-white" />
                      ))}
                      {c.members.length > 5 && <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-muted ring-2 ring-white">+{c.members.length - 5}</span>}
                    </div>
                    <ChevronDown className="h-5 w-5 text-muted transition group-open:rotate-180" />
                  </summary>
                  <div className="border-t border-line px-4 pb-4 pt-4">
                    {c.description && <p className="mb-4 text-sm text-muted">{c.description}</p>}
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {c.members.map((m) => (
                        <Link key={m.id} href={`${base}/members/${m.memberId}`} className="flex items-center gap-3 rounded-xl border border-line p-3 hover:border-brand-200 hover:bg-brand-50/40">
                          <Avatar src={fileUrl(m.member.photoFileId)} name={m.member.name} />
                          <div className="min-w-0">
                            <div className="truncate text-sm font-semibold">{m.member.name}</div>
                            <div className="text-xs font-medium text-brand-600">{m.designation}</div>
                          </div>
                        </Link>
                      ))}
                    </div>
                    {write && (
                      <div className="mt-4 flex justify-end gap-2">
                        <LinkButton href={`${base}/meetings/new?committee=${c.id}`} variant="outline" size="sm">
                          <CalendarClock className="h-4 w-4" /> Schedule Meeting
                        </LinkButton>
                        <LinkButton href={`${base}/committees/${c.id}/edit`} variant="outline" size="sm">
                          <Pencil className="h-4 w-4" /> Edit
                        </LinkButton>
                        <InlineAction action={deleteCommittee.bind(null, slug)} hidden={{ id: c.id }} confirm={`Delete ${c.name}? Its meetings will be kept as General Body meetings.`} btn="inline-flex h-8 items-center gap-1 rounded-lg px-3 text-sm font-semibold text-rose-600 hover:bg-rose-50">
                          <Trash2 className="h-4 w-4" /> Delete
                        </InlineAction>
                      </div>
                    )}
                  </div>
                </details>
              </Card>
            );
          })}
          {pg.total > pg.size && (
            <Card>
              <Pagination base={`${base}/committees`} params={q} total={pg.total} page={pg.page} size={pg.size} noun="committees" />
            </Card>
          )}
        </div>
        <Card className="h-fit">
          <CardHeader title="Next Meetings" action={<Link href={`${base}/meetings`} className="text-sm font-semibold text-brand-600">View all</Link>} />
          <div className="space-y-3 p-4">
            {upcoming.length === 0 && <p className="text-sm text-muted">No upcoming meetings.</p>}
            {upcoming.map((m) => (
              <Link key={m.id} href={`${base}/meetings/${m.id}`} className="block rounded-xl bg-gradient-to-br from-brand-50 to-white p-4 ring-1 ring-brand-100 hover:ring-brand-300">
                <div className="text-xs font-semibold uppercase tracking-wide text-brand-600">{m.committee?.name ?? "General Body"}</div>
                <div className="mt-1 font-bold">{m.title}</div>
                <div className="mt-2 space-y-1 text-xs text-muted">
                  <div className="flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5" /> {fmtDate(m.date)} {m.startTime && `· ${fmtTime(m.startTime)}`}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5" /> {m.venue}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5" /> {m._count.invitees} invitees
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}
