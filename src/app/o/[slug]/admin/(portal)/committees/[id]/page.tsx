import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarCheck, CalendarClock, CalendarDays, Clock, Crown, MapPin, Pencil, Phone, Users } from "lucide-react";
import { FilterBar, sp } from "@/components/list-tools";
import { Avatar, Card, CardHeader, EmptyState, MiniStat, PageHeader, Pill, StatusPill, Table, Td, Th, LinkButton } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { cn, fmtDate, fmtTime, todayUTC } from "@/lib/format";
import { fileUrl } from "@/lib/storage";
import { designationRank } from "../committee-data";

export const metadata = { title: "Committee" };

/** Committee detail: term, counts and the full member list (office bearers first), plus its meetings. */
export default async function CommitteeView({ params, searchParams }: PageProps<"/o/[slug]/admin/committees/[id]">) {
  const { slug, id } = await params;
  const q = await searchParams;
  const { org, can } = await requireOrgAdmin(slug);
  const c = await db.committee.findFirst({
    where: { id: Number(id) || 0, orgId: org.id },
    include: {
      members: { include: { member: { select: { id: true, name: true, membershipCode: true, mobile: true, photoFileId: true, status: true } } }, orderBy: { id: "asc" } },
      meetings: { orderBy: [{ date: "desc" }, { startTime: "desc" }], take: 8, select: { id: true, title: true, date: true, startTime: true, venue: true, status: true } },
      _count: { select: { meetings: true } },
    },
  });
  if (!c) notFound();

  const base = `/o/${slug}/admin`;
  const today = todayUTC();
  const active = c.isActive && c.toDate >= today;
  const write = can("committees:write");
  const search = (sp(q, "q") ?? "").trim();
  const term = search.toLowerCase();

  const sorted = [...c.members].sort((a, b) => designationRank(a.designation) - designationRank(b.designation));
  const bearers = sorted.filter((m) => designationRank(m.designation) < 9).length;
  const list = term
    ? sorted.filter((m) => [m.member.name, m.member.membershipCode, m.member.mobile, m.designation].some((v) => v.toLowerCase().includes(term)))
    : sorted;
  const upcoming = c.meetings.filter((m) => m.status === "SCHEDULED" && m.date >= today).length;
  const phone = (v: string) => (/^\+?\d[\d\s-]{6,}$/.test(v) ? v : null);

  return (
    <>
      <PageHeader
        title={c.name}
        subtitle={c.description || "Committee"}
        back={{ href: `${base}/committees`, label: "Committees" }}
        actions={
          write && (
            <div className="flex flex-wrap gap-2">
              <LinkButton href={`${base}/committees/${c.id}/edit`} variant="outline">
                <Pencil className="h-4 w-4" /> Edit
              </LinkButton>
              <LinkButton href={`${base}/meetings/new?committee=${c.id}`}>
                <CalendarClock className="h-4 w-4" /> Schedule Meeting
              </LinkButton>
            </div>
          )
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MiniStat icon={Users} tone="blue" label="Members" value={c.members.length} />
        <MiniStat icon={Crown} tone="violet" label="Office Bearers" value={bearers} />
        <MiniStat icon={CalendarCheck} tone="green" label="Meetings" value={c._count.meetings} sub={upcoming ? `${upcoming} upcoming` : undefined} />
        <MiniStat
          icon={CalendarDays}
          tone={active ? "amber" : "slate"}
          label="Term"
          value={<span className="text-base">{fmtDate(c.fromDate)} – {fmtDate(c.toDate)}</span>}
          sub={<Pill tone={active ? "green" : "slate"}>{active ? "Active" : "Inactive"}</Pill>}
        />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1fr_340px]">
        <Card>
          <CardHeader title={`Members (${c.members.length})`} />
          {c.members.length > 0 && <FilterBar base={`${base}/committees/${c.id}`} q={search} qPlaceholder="Search name, member ID, mobile or role…" />}
          <div className="p-4">
            {c.members.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No members yet"
                text="Add members and their designations to this committee."
                action={
                  write && (
                    <LinkButton href={`${base}/committees/${c.id}/edit`} size="sm">
                      <Pencil className="h-4 w-4" /> Add members
                    </LinkButton>
                  )
                }
              />
            ) : list.length === 0 ? (
              <EmptyState icon={Users} title="No members match" text="Try a different name, ID, mobile or role." />
            ) : (
              <Table className="[&_table]:min-w-[640px]">
                <thead>
                  <tr>
                    <Th className="w-10">#</Th>
                    <Th>Member</Th>
                    <Th>Designation</Th>
                    <Th>Mobile</Th>
                    <Th>Status</Th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((m, i) => {
                    const bearer = designationRank(m.designation) < 9;
                    const tel = phone(m.member.mobile);
                    return (
                      <tr key={m.id}>
                        <Td className="text-xs font-semibold text-muted">{i + 1}</Td>
                        <Td>
                          <Link href={`${base}/members/${m.member.id}`} className="flex items-center gap-3 hover:text-brand-600">
                            <Avatar src={fileUrl(m.member.photoFileId)} name={m.member.name} size={36} />
                            <span className="min-w-0">
                              <span className="block truncate font-semibold text-ink">{m.member.name}</span>
                              <span className="font-mono text-[11px] text-muted">{m.member.membershipCode}</span>
                            </span>
                          </Link>
                        </Td>
                        <Td>
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold",
                              bearer ? "bg-violet-50 text-violet-700 ring-1 ring-inset ring-violet-100" : "bg-slate-100 text-slate-700",
                            )}>
                            {bearer && <Crown className="h-3 w-3" />}
                            {m.designation}
                          </span>
                        </Td>
                        <Td className="whitespace-nowrap text-sm">
                          {tel ? (
                            <a href={`tel:${tel.replace(/[^\d+]/g, "")}`} className="inline-flex items-center gap-1.5 hover:text-brand-600">
                              <Phone className="h-3.5 w-3.5 text-muted" /> {tel}
                            </a>
                          ) : (
                            <span className="text-xs text-muted">Not added</span>
                          )}
                        </Td>
                        <Td>
                          <StatusPill status={m.member.status} />
                        </Td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            )}
          </div>
        </Card>

        <Card className="h-fit">
          <CardHeader
            title="Meetings"
            action={
              c._count.meetings > 0 && (
                <Link href={`${base}/meetings?committee=${c.id}`} className="text-sm font-semibold text-brand-600">
                  View all
                </Link>
              )
            }
          />
          <div className="space-y-2 p-4">
            {c.meetings.length === 0 && <p className="text-sm text-muted">No meetings yet.</p>}
            {c.meetings.map((m) => (
              <Link key={m.id} href={`${base}/meetings/${m.id}`} className="block rounded-xl border border-line p-3 hover:border-brand-200 hover:bg-brand-50/40">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-semibold text-ink">{m.title}</span>
                  <StatusPill status={m.status} />
                </div>
                <div className="mt-1.5 space-y-1 text-xs text-muted">
                  <div className="flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5" /> {fmtDate(m.date)}
                    {m.startTime && ` · ${fmtTime(m.startTime)}`}
                  </div>
                  {m.venue && (
                    <div className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5" /> {m.venue}
                    </div>
                  )}
                </div>
              </Link>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}
