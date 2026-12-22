import Link from "next/link";
import { CalendarCheck2, CalendarClock, CalendarX2, CalendarDays, Eye, NotebookPen, Pencil, Plus } from "lucide-react";
import { DeactivatedBanner, DeactivatedTag, DeactivatedToggle, ReactivateButton, showingDeactivated } from "@/components/deactivated";
import { FilterBar, FilterDate, FilterSelect, Pagination, Tabs, pageOf, sp } from "@/components/list-tools";
import { Card, EmptyState, LinkButton, MiniStat, PageHeader, StatusPill, Table, Td, Th } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { ONLY_DEACTIVATED } from "@/lib/deactivate";
import { fmtDate, fmtTime, parseDateInput, todayUTC } from "@/lib/format";
import type { Prisma } from "@/generated/prisma/client";

export const metadata = { title: "Meetings" };

export default async function MeetingsPage({ params, searchParams }: PageProps<"/o/[slug]/admin/meetings">) {
  const { slug } = await params;
  const q = await searchParams;
  const { org, can } = await requireOrgAdmin(slug, "meetings");
  const base = `/o/${slug}/admin`;
  const today = todayUTC();
  const status = sp(q, "status");
  const committee = sp(q, "committee");
  const from = parseDateInput(sp(q, "from"));
  const to = parseDateInput(sp(q, "to"));
  const search = sp(q, "q") ?? "";
  const off = showingDeactivated(q);
  const where: Prisma.MeetingWhereInput = {
    orgId: org.id,
    status: status ? (status as "SCHEDULED") : undefined,
    committeeId: committee === "general" ? null : Number(committee) || undefined,
    date: from || to ? { gte: from ?? undefined, lte: to ?? undefined } : undefined,
    ...(search ? { OR: [{ title: { contains: search } }, { venue: { contains: search } }] } : {}),
    ...(off ? ONLY_DEACTIVATED : {}),
  };
  const { page, size, skip, take } = pageOf(q, 10);
  const [total, meetings, committees, counts, upcoming, offCount] = await Promise.all([
    db.meeting.count({ where }),
    db.meeting.findMany({
      where,
      include: { committee: true, invitees: { select: { response: true, viewedAt: true } } },
      orderBy: [{ date: "desc" }, { startTime: "desc" }],
      skip,
      take,
    }),
    db.committee.findMany({ where: { orgId: org.id }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.meeting.groupBy({ by: ["status"], where: { orgId: org.id }, _count: true }),
    db.meeting.count({ where: { orgId: org.id, status: "SCHEDULED", date: { gte: today } } }),
    db.meeting.count({ where: { orgId: org.id, ...ONLY_DEACTIVATED } }),
  ]);
  const c = (s: string) => counts.find((x) => x.status === s)?._count ?? 0;
  const canCreate = can("meetings:create");
  const canEdit = can("meetings:edit");
  const canDelete = can("meetings:delete");

  return (
    <>
      <PageHeader
        title="Committees & Meetings"
        subtitle="Schedule meetings, collect responses and record minutes."
        actions={
          canCreate && (
            <LinkButton href={`${base}/meetings/new`}>
              <Plus className="h-4 w-4" /> Create Meeting
            </LinkButton>
          )
        }>
        <Tabs
          items={[
            { href: `${base}/committees`, label: "Committees", active: false },
            { href: `${base}/meetings`, label: "Meetings", active: true, count: c("SCHEDULED") + c("COMPLETED") + c("CANCELLED") },
          ]}
        />
      </PageHeader>
      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MiniStat icon={CalendarDays} tone="blue" label="Total Meetings" value={c("SCHEDULED") + c("COMPLETED") + c("CANCELLED")} />
        <MiniStat icon={CalendarClock} tone="amber" label="Upcoming" value={upcoming} />
        <MiniStat icon={CalendarCheck2} tone="green" label="Completed" value={c("COMPLETED")} />
        <MiniStat icon={CalendarX2} tone="rose" label="Cancelled" value={c("CANCELLED")} />
      </div>
      <Card>
        <FilterBar base={`${base}/meetings`} q={search} qPlaceholder="Search title or venue…" extra={canDelete && <DeactivatedToggle base={`${base}/meetings`} showing={off} count={offCount} />}>
          {off && <input type="hidden" name="deactivated" value="1" />}
          <FilterSelect name="committee" label="Committee" value={committee} options={[{ value: "", label: "All" }, { value: "general", label: "General Body" }, ...committees.map((x) => ({ value: String(x.id), label: x.name }))]} />
          <FilterSelect name="status" label="Status" value={status} options={[{ value: "", label: "All" }, { value: "SCHEDULED", label: "Scheduled" }, { value: "COMPLETED", label: "Completed" }, { value: "CANCELLED", label: "Cancelled" }]} />
          <FilterDate name="from" label="From" value={sp(q, "from")} />
          <FilterDate name="to" label="To" value={sp(q, "to")} />
        </FilterBar>
        {off && <DeactivatedBanner what="meetings" base={`${base}/meetings`} />}
        <div className="p-4">
          {meetings.length === 0 ? (
            off ? <EmptyState icon={CalendarDays} title="No deactivated meetings" /> : <EmptyState icon={CalendarDays} title="No meetings found" text="Create a meeting to invite committee members or the general body." />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Date & Time</Th>
                  <Th>Meeting</Th>
                  <Th>Committee</Th>
                  <Th>Venue</Th>
                  <Th>Responses</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {meetings.map((m) => {
                  const acc = m.invitees.filter((i) => i.response === "ACCEPTED").length;
                  const rej = m.invitees.filter((i) => i.response === "REJECTED").length;
                  const ten = m.invitees.filter((i) => i.response === "TENTATIVE").length;
                  return (
                    <tr key={m.id} className="hover:bg-slate-50/60">
                      <Td className="whitespace-nowrap">
                        <div className="font-semibold">{fmtDate(m.date)}</div>
                        <div className="text-xs text-muted">{m.startTime ? `${fmtTime(m.startTime)}${m.endTime ? ` – ${fmtTime(m.endTime)}` : ""}` : "–"}</div>
                      </Td>
                      <Td>
                        {off ? (
                          <span className="font-semibold text-muted">{m.title}</span>
                        ) : (
                          <Link href={`${base}/meetings/${m.id}`} className="font-semibold hover:text-brand-600">
                            {m.title}
                          </Link>
                        )}
                      </Td>
                      <Td>{m.committee?.name ?? <span className="text-muted">General Body</span>}</Td>
                      <Td className="max-w-[180px] truncate">{m.venue}</Td>
                      <Td className="whitespace-nowrap text-xs">
                        {m.responseMode === "NONE" ? (
                          <span className="text-muted">{m.invitees.length} invited · not required</span>
                        ) : (
                          <>
                            <span className="font-semibold text-emerald-600">{acc}✓</span> · <span className="font-semibold text-rose-600">{rej}✗</span>
                            {m.responseMode === "ACCEPT_REJECT_TENTATIVE" && (
                              <>
                                {" "}
                                · <span className="font-semibold text-amber-600">{ten}?</span>
                              </>
                            )}
                            <span className="text-muted"> / {m.invitees.length}</span>
                          </>
                        )}
                      </Td>
                      <Td>
                        {off ? <DeactivatedTag at={m.deactivatedAt} /> : <StatusPill status={m.status} />}
                      </Td>
                      <Td>
                        {off ? (
                          canDelete && (
                            <div className="flex justify-end">
                              <ReactivateButton slug={slug} kind="meeting" id={m.id} />
                            </div>
                          )
                        ) : (
                        <div className="flex justify-end gap-1">
                          <LinkButton href={`${base}/meetings/${m.id}`} variant="ghost" size="sm" title="View">
                            <Eye className="h-4 w-4" />
                          </LinkButton>
                          {canEdit && (
                            <>
                              <LinkButton href={`${base}/meetings/${m.id}/edit`} variant="ghost" size="sm" title="Edit">
                                <Pencil className="h-4 w-4" />
                              </LinkButton>
                              <LinkButton href={`${base}/meetings/${m.id}/minutes`} variant="ghost" size="sm" title="Agendas & Resolutions">
                                <NotebookPen className="h-4 w-4" />
                              </LinkButton>
                            </>
                          )}
                        </div>
                        )}
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </div>
        <Pagination base={`${base}/meetings`} params={q} total={total} page={page} size={size} noun="meetings" />
      </Card>
    </>
  );
}
