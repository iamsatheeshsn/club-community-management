import Link from "next/link";
import { CalendarClock, CalendarDays, Clock, MapPin, Pencil, Plus, Trash2, Users } from "lucide-react";
import { Modal } from "@/components/client-bits";
import { InlineAction } from "@/components/form";
import { FilterBar, FilterSelect, Pagination, Tabs, paginate, sp } from "@/components/list-tools";
import { Avatar, Card, CardHeader, EmptyState, IconTile, LinkButton, PageHeader, Pill, TONES, Table, Td, Th, type Tone } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { cn, fmtDate, fmtTime, todayUTC } from "@/lib/format";
import { fileUrl } from "@/lib/storage";
import { deleteCommittee } from "@/server/committees";

export const metadata = { title: "Committees" };

const ROW_TONES: Tone[] = ["blue", "violet", "green", "amber", "rose", "sky"];

/** Office-bearers first (President, Chair, Convener…), then everyone else in the order they were added. */
function designationRank(d: string) {
  const s = d.toLowerCase();
  if (/(^|\s)(president|chair|chairman|chairperson|convener|convenor|captain|head|lead)/.test(s) && !/vice|deputy|joint|asst|assistant/.test(s)) return 0;
  if (/vice|deputy/.test(s)) return 1;
  if (/secretary/.test(s)) return /joint|asst|assistant/.test(s) ? 3 : 2;
  if (/treasurer/.test(s)) return 4;
  if (/coordinator|co-ordinator/.test(s)) return 5;
  return 9;
}

export default async function CommitteesPage({ params, searchParams }: PageProps<"/o/[slug]/admin/committees">) {
  const { slug } = await params;
  const q = await searchParams;
  const { org, can } = await requireOrgAdmin(slug);
  const base = `/o/${slug}/admin`;
  const today = todayUTC();
  const search = sp(q, "q") ?? "";
  const status = sp(q, "status") ?? "";

  const [all, upcoming, scheduled] = await Promise.all([
    db.committee.findMany({
      where: { orgId: org.id },
      include: { members: { include: { member: true }, orderBy: { id: "asc" } }, _count: { select: { meetings: true } } },
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
    }),
    db.meeting.findMany({ where: { orgId: org.id, status: "SCHEDULED", date: { gte: today } }, include: { committee: true, _count: { select: { invitees: true } } }, orderBy: [{ date: "asc" }, { startTime: "asc" }], take: 4 }),
    db.meeting.findMany({
      where: { orgId: org.id, status: "SCHEDULED", date: { gte: today }, committeeId: { not: null } },
      select: { id: true, committeeId: true, date: true, startTime: true, title: true },
      orderBy: [{ date: "asc" }, { startTime: "asc" }],
    }),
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
  const write = can("committees:write");
  const pg = paginate(committees, q, 10);
  const toneOf = new Map(all.map((c, i) => [c.id, ROW_TONES[i % ROW_TONES.length]]));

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
            { href: `${base}/committees`, label: "Committees", active: true, count: all.length },
            { href: `${base}/meetings`, label: "Meetings", active: false },
          ]}
        />
      </PageHeader>

      <Card>
        <FilterBar base={`${base}/committees`} q={search} qPlaceholder="Search committees or members…">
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

        <div className="p-4">
          {committees.length === 0 ? (
            all.length === 0 ? (
              <EmptyState icon={Users} title="No committees yet" text="Create committees like Executive, Sports or Cultural and add members with designations." />
            ) : (
              <EmptyState icon={Users} title="No committees match" text="Try a different name or clear the filters." />
            )
          ) : (
            <Table className="[&_table]:min-w-[980px]">
              <thead>
                <tr>
                  <Th className="w-10">#</Th>
                  <Th>Committee</Th>
                  <Th>Term</Th>
                  <Th>Office Bearers</Th>
                  <Th>Members</Th>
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
                  const members = [...c.members].sort((a, b) => designationRank(a.designation) - designationRank(b.designation));
                  const bearers = members.filter((m) => designationRank(m.designation) < 9).slice(0, 2);
                  const leads = bearers.length ? bearers : members.slice(0, 1);
                  const next = nextMeeting.get(c.id);
                  return (
                    <tr key={c.id} className="group">
                      <Td className="text-xs font-semibold text-muted">{(pg.page - 1) * pg.size + i + 1}</Td>

                      <Td className="min-w-[210px] py-3">
                        <div className="flex items-center gap-3">
                          <IconTile icon={Users} tone={tone} />
                          <div className="min-w-0">
                            <div className="truncate font-bold text-ink">{c.name}</div>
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

                      <Td className="min-w-[170px]">
                        {leads.length === 0 ? (
                          <span className="text-xs text-muted">—</span>
                        ) : (
                          <div className="space-y-1.5">
                            {leads.map((m) => (
                              <Link key={m.id} href={`${base}/members/${m.memberId}`} className="flex items-center gap-2 hover:text-brand-600">
                                <Avatar src={fileUrl(m.member.photoFileId)} name={m.member.name} size={26} />
                                <span className="min-w-0">
                                  <span className="block truncate text-[13px] font-semibold leading-4">{m.member.name}</span>
                                  <span className={cn("block text-[11px] font-medium leading-4", active ? "text-brand-600" : "text-muted")}>{m.designation}</span>
                                </span>
                              </Link>
                            ))}
                          </div>
                        )}
                      </Td>

                      <Td>
                        {c.members.length === 0 ? (
                          <span className="text-xs text-muted">No members</span>
                        ) : (
                          <Modal
                            title={`${c.name} · ${c.members.length} member${c.members.length > 1 ? "s" : ""}`}
                            triggerClass="flex items-center rounded-xl p-1 text-left hover:bg-brand-50"
                            trigger={
                              <span className="flex -space-x-2" title={`View all ${c.members.length} members`}>
                                {members.slice(0, 3).map((m) => (
                                  <Avatar key={m.id} src={fileUrl(m.member.photoFileId)} name={m.member.name} size={28} />
                                ))}
                                <span className="relative inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-brand-50 px-1.5 text-[11px] font-bold text-brand-700 ring-2 ring-white">
                                  {c.members.length > 3 ? `+${c.members.length - 3}` : <Users className="h-3.5 w-3.5" />}
                                </span>
                              </span>
                            }>
                            <div className="grid gap-2 sm:grid-cols-2">
                              {members.map((m) => (
                                <Link key={m.id} href={`${base}/members/${m.memberId}`} className="flex items-center gap-3 rounded-xl border border-line p-2.5 hover:border-brand-200 hover:bg-brand-50/40">
                                  <Avatar src={fileUrl(m.member.photoFileId)} name={m.member.name} size={38} />
                                  <span className="min-w-0">
                                    <span className="block truncate text-sm font-semibold text-ink">{m.member.name}</span>
                                    <span className={cn("mt-0.5 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold", TONES[tone].soft)}>{m.designation}</span>
                                  </span>
                                </Link>
                              ))}
                            </div>
                          </Modal>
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
                        <Pill tone={active ? "green" : "slate"}>{active ? "Active" : "Inactive"}</Pill>
                      </Td>

                      <Td className="text-right">
                        {write ? (
                          <div className="flex items-center justify-end gap-1">
                            <Link href={`${base}/meetings/new?committee=${c.id}`} title="Schedule meeting" className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-brand-600 hover:bg-brand-50">
                              <CalendarClock className="h-4 w-4" />
                            </Link>
                            <Link href={`${base}/committees/${c.id}/edit`} title="Edit committee" className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100">
                              <Pencil className="h-4 w-4" />
                            </Link>
                            <InlineAction
                              action={deleteCommittee.bind(null, slug)}
                              hidden={{ id: c.id }}
                              confirm={`Delete ${c.name}? Its meetings will be kept as General Body meetings.`}
                              btn="inline-flex h-8 w-8 items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50"
                              title={`Delete ${c.name}`}>
                              <Trash2 className="h-4 w-4" />
                            </InlineAction>
                          </div>
                        ) : (
                          <span className="text-xs text-muted">—</span>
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
        <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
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
