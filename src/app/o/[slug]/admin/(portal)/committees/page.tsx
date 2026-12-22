import Link from "next/link";
import { CalendarClock, CalendarDays, Clock, Eye, MapPin, Pencil, Plus, Ban, Users } from "lucide-react";
import { DeactivatedBanner, DeactivatedTag, DeactivatedToggle, ReactivateButton, showingDeactivated } from "@/components/deactivated";
import { InlineAction } from "@/components/form";
import { FilterBar, FilterSelect, Pagination, Tabs, paginate, sp } from "@/components/list-tools";
import { Card, CardHeader, EmptyState, IconTile, LinkButton, PageHeader, Pill, Table, Td, Th, type Tone } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { ACTIVE, ONLY_DEACTIVATED } from "@/lib/deactivate";
import { fmtDate, fmtTime, todayUTC } from "@/lib/format";
import { deleteCommittee } from "@/server/committees";

export const metadata = { title: "Committees" };

const ROW_TONES: Tone[] = ["blue", "violet", "green", "amber", "rose", "sky"];

export default async function CommitteesPage({ params, searchParams }: PageProps<"/o/[slug]/admin/committees">) {
  const { slug } = await params;
  const q = await searchParams;
  const { org, can } = await requireOrgAdmin(slug, "committees");
  const base = `/o/${slug}/admin`;
  const today = todayUTC();
  const search = sp(q, "q") ?? "";
  const status = sp(q, "status") ?? "";
  const off = showingDeactivated(q);

  const [all, upcoming, scheduled, offCount] = await Promise.all([
    db.committee.findMany({
      where: { orgId: org.id, ...(off ? ONLY_DEACTIVATED : {}) },
      include: { members: { select: { member: { select: { name: true } } } }, _count: { select: { meetings: { where: ACTIVE }, members: true } } },
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
    }),
    db.meeting.findMany({ where: { orgId: org.id, status: "SCHEDULED", date: { gte: today } }, include: { committee: true, _count: { select: { invitees: true } } }, orderBy: [{ date: "asc" }, { startTime: "asc" }], take: 4 }),
    db.meeting.findMany({
      where: { orgId: org.id, status: "SCHEDULED", date: { gte: today }, committeeId: { not: null } },
      select: { id: true, committeeId: true, date: true, startTime: true, title: true },
      orderBy: [{ date: "asc" }, { startTime: "asc" }],
    }),
    db.committee.count({ where: { orgId: org.id, ...ONLY_DEACTIVATED } }),
  ]);
  const nextMeeting = new Map<number, (typeof scheduled)[number]>();
  for (const m of scheduled) if (m.committeeId && !nextMeeting.has(m.committeeId)) nextMeeting.set(m.committeeId, m);

  const isActive = (c: (typeof all)[number]) => c.isActive && c.toDate >= today;
  const activeCount = all.filter(isActive).length;
  const term = search.trim().toLowerCase();
  const committees = all.filter(
    (c) =>
      (!status || (status === "ACTIVE") === isActive(c)) &&
      (!term || c.name.toLowerCase().includes(term) || c.members.some((m) => m.member.name.toLowerCase().includes(term))),
  );
  const canCreate = can("committees:create");
  const canEdit = can("committees:edit");
  const canDelete = can("committees:delete");
  const canMeet = can("meetings:create");
  const pg = paginate(committees, q, 10);
  const toneOf = new Map(all.map((c, i) => [c.id, ROW_TONES[i % ROW_TONES.length]]));

  return (
    <>
      <PageHeader
        title="Committees & Meetings"
        subtitle="Manage committees, their members and meetings."
        actions={
          canCreate && (
            <LinkButton href={`${base}/committees/new`}>
              <Plus className="h-4 w-4" /> Add Committee
            </LinkButton>
          )
        }>
        <Tabs
          items={[
            { href: `${base}/committees`, label: "Committees", active: true, count: off ? undefined : all.length },
            { href: `${base}/meetings`, label: "Meetings", active: false },
          ]}
        />
      </PageHeader>

      <Card>
        <FilterBar base={`${base}/committees`} q={search} qPlaceholder="Search committees or members…" extra={canDelete && <DeactivatedToggle base={`${base}/committees`} showing={off} count={offCount} />}>
          {off && <input type="hidden" name="deactivated" value="1" />}
          <FilterSelect
            name="status"
            label="Status"
            value={status}
            options={[
              { value: "", label: `All (${all.length})` },
              { value: "ACTIVE", label: `Active (${activeCount})` },
              { value: "INACTIVE", label: `Inactive (${all.length - activeCount})` },
            ]}
          />
        </FilterBar>
        {off && <DeactivatedBanner what="committees" base={`${base}/committees`} />}

        <div className="p-4">
          {committees.length === 0 ? (
            off && all.length === 0 ? (
              <EmptyState icon={Users} title="No deactivated committees" />
            ) : all.length === 0 ? (
              <EmptyState icon={Users} title="No committees yet" text="Create committees like Executive, Sports or Cultural and add members with designations." />
            ) : (
              <EmptyState icon={Users} title="No committees match" text="Try a different name or clear the filters." />
            )
          ) : (
            <Table className="[&_table]:min-w-[860px]">
              <thead>
                <tr>
                  <Th className="w-10">#</Th>
                  <Th>Committee</Th>
                  <Th>Term</Th>
                  <Th className="text-center">Members</Th>
                  <Th className="text-center">Meetings</Th>
                  <Th>Next Meeting</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {pg.items.map((c, i) => {
                  const active = isActive(c);
                  const tone = active ? toneOf.get(c.id)! : "slate";
                  const next = nextMeeting.get(c.id);
                  return (
                    <tr key={c.id} className="group">
                      <Td className="text-xs font-semibold text-muted">{(pg.page - 1) * pg.size + i + 1}</Td>

                      <Td className="min-w-[210px] py-3">
                        <div className="flex items-center gap-3">
                          <IconTile icon={Users} tone={tone} />
                          <div className="min-w-0">
                            {off ? (
                              <span className="block truncate font-bold text-muted">{c.name}</span>
                            ) : (
                              <Link href={`${base}/committees/${c.id}`} className="block truncate font-bold text-ink hover:text-brand-600">
                                {c.name}
                              </Link>
                            )}
                            <div className="line-clamp-1 max-w-[220px] text-xs text-muted" title={c.description ?? undefined}>
                              {c.description || "No description"}
                            </div>
                          </div>
                        </div>
                      </Td>

                      <Td className="whitespace-nowrap">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-ink">
                          <CalendarDays className="h-3.5 w-3.5 text-muted" /> {fmtDate(c.fromDate)}
                        </div>
                        <div className="pl-5 text-xs text-muted">to {fmtDate(c.toDate)}</div>
                      </Td>

                      <Td className="text-center">
                        {off ? (
                          <span className="inline-flex h-8 min-w-10 items-center justify-center gap-1.5 rounded-lg bg-slate-100 px-2.5 text-sm font-bold text-muted">
                            <Users className="h-3.5 w-3.5" /> {c._count.members}
                          </span>
                        ) : (
                        <Link
                          href={`${base}/committees/${c.id}`}
                          title={`View all ${c._count.members} members`}
                          className="inline-flex h-8 min-w-10 items-center justify-center gap-1.5 rounded-lg bg-brand-50 px-2.5 text-sm font-bold text-brand-700 ring-1 ring-inset ring-brand-100 hover:bg-brand-100">
                          <Users className="h-3.5 w-3.5" /> {c._count.members}
                        </Link>
                        )}
                      </Td>

                      <Td className="text-center">
                        <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-lg bg-slate-100 px-2 text-xs font-bold text-ink">{c._count.meetings}</span>
                      </Td>

                      <Td className="min-w-[140px]">
                        {next ? (
                          <Link href={`${base}/meetings/${next.id}`} className="block hover:text-brand-600">
                            <span className="block max-w-[170px] truncate text-[13px] font-semibold">{next.title}</span>
                            <span className="text-xs text-muted">
                              {fmtDate(next.date)}
                              {next.startTime && ` · ${fmtTime(next.startTime)}`}
                            </span>
                          </Link>
                        ) : (
                          <span className="text-xs text-muted">Not scheduled</span>
                        )}
                      </Td>

                      <Td>
                        {off ? <DeactivatedTag at={c.deactivatedAt} /> : <Pill tone={active ? "green" : "slate"}>{active ? "Active" : "Inactive"}</Pill>}
                      </Td>

                      <Td className="text-right">
                        {off ? (
                          canDelete && (
                            <div className="flex justify-end">
                              <ReactivateButton slug={slug} kind="committee" id={c.id} />
                            </div>
                          )
                        ) : (
                        <div className="flex items-center justify-end gap-1">
                          <Link href={`${base}/committees/${c.id}`} title="View committee" className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100">
                            <Eye className="h-4 w-4" />
                          </Link>
                          {canMeet && (
                            <Link href={`${base}/meetings/new?committee=${c.id}`} title="Schedule meeting" className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-brand-600 hover:bg-brand-50">
                              <CalendarClock className="h-4 w-4" />
                            </Link>
                          )}
                          {canEdit && (
                            <Link href={`${base}/committees/${c.id}/edit`} title="Edit committee" className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100">
                              <Pencil className="h-4 w-4" />
                            </Link>
                          )}
                          {canDelete && (
                            <InlineAction
                              action={deleteCommittee.bind(null, slug)}
                              hidden={{ id: c.id }}
                              confirm={`Deactivate ${c.name}? It will be hidden from lists and the member directory. Its members and meetings are kept and you can reactivate it later.`}
                              btn="inline-flex h-8 w-8 items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50"
                              title={`Deactivate ${c.name}`}>
                              <Ban className="h-4 w-4" />
                            </InlineAction>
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
        {pg.total > pg.size && <Pagination base={`${base}/committees`} params={q} total={pg.total} page={pg.page} size={pg.size} noun="committees" />}
      </Card>

      <Card className="mt-4">
        <CardHeader title="Next Meetings" action={<Link href={`${base}/meetings`} className="text-sm font-semibold text-brand-600">View all</Link>} />
        <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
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
    </>
  );
}
