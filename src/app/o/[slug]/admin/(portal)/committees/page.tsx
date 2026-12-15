import Link from "next/link";
import { CalendarCheck2, CalendarClock, CalendarDays, ChevronDown, Clock, MapPin, Pencil, Plus, Trash2, Users } from "lucide-react";
import { InlineAction } from "@/components/form";
import { FilterBar, FilterSelect, Pagination, Tabs, paginate, sp } from "@/components/list-tools";
import { Avatar, Card, CardHeader, EmptyState, IconTile, LinkButton, PageHeader, TONES, type Tone } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { cn, fmtDate, fmtTime, todayUTC } from "@/lib/format";
import { fileUrl } from "@/lib/storage";
import { deleteCommittee } from "@/server/committees";

export const metadata = { title: "Committees" };

const CARD_TONES: Tone[] = ["blue", "violet", "green", "amber", "rose", "sky"];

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

  const [all, upcoming, nextByCommittee] = await Promise.all([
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
  const nextMeeting = new Map<number, (typeof nextByCommittee)[number]>();
  for (const m of nextByCommittee) if (m.committeeId && !nextMeeting.has(m.committeeId)) nextMeeting.set(m.committeeId, m);

  const isActive = (c: (typeof all)[number]) => c.isActive && c.toDate >= today;
  const activeCount = all.filter(isActive).length;
  const term = search.trim().toLowerCase();
  const committees = all.filter(
    (c) =>
      (!status || (status === "ACTIVE") === isActive(c)) &&
      (!term || c.name.toLowerCase().includes(term) || c.members.some((m) => m.member.name.toLowerCase().includes(term))),
  );
  const write = can("committees:write");
  const pg = paginate(committees, q, 6);
  // keep each card's colour stable across filters/pages
  const toneOf = new Map(all.map((c, i) => [c.id, CARD_TONES[i % CARD_TONES.length]]));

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
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-4">
          <Card className="pb-4">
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
          </Card>

          {committees.length === 0 && (
            <Card>
              {all.length === 0 ? (
                <EmptyState icon={Users} title="No committees yet" text="Create committees like Executive, Sports or Cultural and add members with designations." />
              ) : (
                <EmptyState icon={Users} title="No committees match" text="Try a different name or clear the filters." />
              )}
            </Card>
          )}

          <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {pg.items.map((c) => {
              const active = isActive(c);
              const tone = active ? toneOf.get(c.id)! : "slate";
              const members = [...c.members].sort((a, b) => designationRank(a.designation) - designationRank(b.designation));
              const key = members.slice(0, 3);
              const rest = members.slice(3);
              const next = nextMeeting.get(c.id);
              return (
                <Card key={c.id} className="group/card flex flex-col overflow-hidden transition duration-300 hover:-translate-y-0.5 hover:shadow-lift">
                  {/* coloured banner */}
                  <div className={cn("relative h-16 bg-gradient-to-r", TONES[tone].bar)}>
                    <span className="absolute inset-0 opacity-30 [background-image:radial-gradient(circle_at_1px_1px,white_1px,transparent_0)] [background-size:14px_14px]" />
                    <span className="absolute -right-6 -top-10 h-28 w-28 rounded-full bg-white/15" />
                    <span className={cn("absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold backdrop-blur", active ? "bg-white/90 text-emerald-700" : "bg-white/80 text-slate-600")}>
                      <span className={cn("h-1.5 w-1.5 rounded-full", active ? "bg-emerald-500" : "bg-slate-400")} />
                      {active ? "Active" : "Inactive"}
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col px-4 pb-4">
                    <div className="-mt-6 flex items-end gap-3">
                      <span className="rounded-2xl bg-white p-1 shadow-md">
                        <IconTile icon={Users} tone={tone} size="lg" />
                      </span>
                    </div>
                    <h3 className="mt-2 truncate text-base font-bold text-ink" title={c.name}>
                      {c.name}
                    </h3>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                      <CalendarDays className="h-3.5 w-3.5" /> {fmtDate(c.fromDate)} – {fmtDate(c.toDate)}
                    </p>
                    <p className="mt-2 line-clamp-2 min-h-[2.5rem] text-[13px] leading-5 text-slate-600">{c.description || "No description added."}</p>

                    {/* quick stats */}
                    <div className="mt-3 grid grid-cols-3 divide-x divide-line rounded-xl bg-slate-50 py-2 text-center ring-1 ring-inset ring-line/60">
                      <div>
                        <div className="text-base font-extrabold text-ink">{c.members.length}</div>
                        <div className="text-[10.5px] font-semibold uppercase tracking-wide text-muted">Members</div>
                      </div>
                      <div>
                        <div className="text-base font-extrabold text-ink">{c._count.meetings}</div>
                        <div className="text-[10.5px] font-semibold uppercase tracking-wide text-muted">Meetings</div>
                      </div>
                      <div className="px-1">
                        <div className={cn("truncate text-sm font-extrabold leading-6", next ? "text-ink" : "text-slate-400")}>{next ? fmtDate(next.date).replace(/ \d{4}$/, "") : "—"}</div>
                        <div className="text-[10.5px] font-semibold uppercase tracking-wide text-muted">Next meeting</div>
                      </div>
                    </div>

                    {/* office bearers */}
                    <div className="mt-3 space-y-1.5">
                      {key.length === 0 && <p className="rounded-xl border border-dashed border-line px-3 py-3 text-center text-xs text-muted">No members added yet.</p>}
                      {key.map((m) => (
                        <Link key={m.id} href={`${base}/members/${m.memberId}`} className="flex items-center gap-2.5 rounded-xl px-2 py-1.5 transition hover:bg-brand-50/60">
                          <Avatar src={fileUrl(m.member.photoFileId)} name={m.member.name} size={34} />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-semibold text-ink">{m.member.name}</div>
                          </div>
                          <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold", TONES[tone].soft)}>{m.designation}</span>
                        </Link>
                      ))}
                    </div>

                    {rest.length > 0 && (
                      <details className="group/more mt-1">
                        <summary className="flex cursor-pointer list-none items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-slate-50">
                          <span className="flex -space-x-2">
                            {rest.slice(0, 5).map((m) => (
                              <Avatar key={m.id} src={fileUrl(m.member.photoFileId)} name={m.member.name} size={26} />
                            ))}
                          </span>
                          <span className="text-xs font-semibold text-brand-600">
                            +{rest.length} more member{rest.length > 1 ? "s" : ""}
                          </span>
                          <ChevronDown className="ml-auto h-4 w-4 text-muted transition group-open/more:rotate-180" />
                        </summary>
                        <div className="mt-1 space-y-1 border-t border-line pt-2">
                          {rest.map((m) => (
                            <Link key={m.id} href={`${base}/members/${m.memberId}`} className="flex items-center gap-2.5 rounded-xl px-2 py-1 transition hover:bg-brand-50/60">
                              <Avatar src={fileUrl(m.member.photoFileId)} name={m.member.name} size={28} />
                              <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink">{m.member.name}</span>
                              <span className="shrink-0 text-[11px] font-medium text-muted">{m.designation}</span>
                            </Link>
                          ))}
                        </div>
                      </details>
                    )}

                    {next && (
                      <Link href={`${base}/meetings/${next.id}`} className="mt-3 flex items-center gap-2 rounded-xl bg-brand-50/70 px-3 py-2 text-xs ring-1 ring-inset ring-brand-100 hover:ring-brand-300">
                        <CalendarCheck2 className="h-4 w-4 shrink-0 text-brand-600" />
                        <span className="min-w-0 flex-1 truncate font-semibold text-brand-800">{next.title}</span>
                        <span className="shrink-0 text-brand-600">
                          {fmtDate(next.date)}
                          {next.startTime && ` · ${fmtTime(next.startTime)}`}
                        </span>
                      </Link>
                    )}

                    <div className="min-h-4 flex-1" />
                    {/* actions */}
                    {write && (
                      <div className="mt-auto flex items-center gap-1.5 border-t border-line pt-3">
                        <LinkButton href={`${base}/meetings/new?committee=${c.id}`} variant="outline" size="sm" className="flex-1 justify-center">
                          <CalendarClock className="h-4 w-4" /> Schedule
                        </LinkButton>
                        <LinkButton href={`${base}/committees/${c.id}/edit`} variant="outline" size="sm" className="flex-1 justify-center">
                          <Pencil className="h-4 w-4" /> Edit
                        </LinkButton>
                        <InlineAction
                          action={deleteCommittee.bind(null, slug)}
                          hidden={{ id: c.id }}
                          confirm={`Delete ${c.name}? Its meetings will be kept as General Body meetings.`}
                          btn="inline-flex h-8 w-8 items-center justify-center rounded-lg text-rose-600 ring-1 ring-inset ring-rose-100 hover:bg-rose-50"
                          title={`Delete ${c.name}`}>
                          <Trash2 className="h-4 w-4" />
                        </InlineAction>
                      </div>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>

          {pg.total > pg.size && (
            <Card>
              <Pagination base={`${base}/committees`} params={q} total={pg.total} page={pg.page} size={pg.size} noun="committees" />
            </Card>
          )}
        </div>

        <Card className="h-fit xl:sticky xl:top-4">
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
