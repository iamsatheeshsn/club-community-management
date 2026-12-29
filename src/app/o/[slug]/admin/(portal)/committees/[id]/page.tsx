import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarCheck, CalendarClock, CalendarDays, Clock, Crown, MapPin, MessageCircle, Pencil, Phone, Users, type LucideIcon } from "lucide-react";
import { FilterBar, sp } from "@/components/list-tools";
import { Avatar, Card, CardHeader, EmptyState, LinkButton, MiniStat, PageHeader, Pill, StatusPill, TONES, type Tone } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { ACTIVE } from "@/lib/deactivate";
import { cn, fmtDate, fmtTime, todayUTC } from "@/lib/format";
import { fileUrl } from "@/lib/storage";
import { designationRank } from "../committee-data";

export const metadata = { title: "Committee" };

/** Colour per role: Patron gold, President/Chair violet, Vice blue, Secretaries sky, Treasurer green, Coordinators rose. */
function roleTone(designation: string): Tone {
  const r = designationRank(designation);
  return r === 0 ? "amber" : r === 1 ? "violet" : r === 2 ? "blue" : r <= 4 ? "sky" : r === 5 ? "green" : r === 6 ? "rose" : "slate";
}

/** "President · പ്രസിഡന്റ്" → ["President", "പ്രസിഡന്റ്"]: the second language goes on its own line. */
function splitRole(designation: string): [string, string | null] {
  const [en, ...more] = designation.split(" · ");
  return [en, more.join(" · ") || null];
}

function GroupTitle({ icon: Icon, label, count }: { icon: LucideIcon; label: string; count: number }) {
  return (
    <h3 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted">
      <Icon className="h-3.5 w-3.5" /> {label}
      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-ink">{count}</span>
      <span className="h-px flex-1 bg-line/70" />
    </h3>
  );
}

/** Call / WhatsApp buttons when the member has a real mobile number; otherwise a quiet "No mobile" note. Non-active members show their status. */
function Contact({ mobile, status, compact, className }: { mobile: string; status: string; compact?: boolean; className?: string }) {
  const digits = /^\+?\d[\d\s-]{6,}$/.test(mobile) ? mobile.replace(/[^\d]/g, "") : null;
  const wa = digits && (digits.length === 10 ? `91${digits}` : digits);
  const btn = "inline-flex h-8 w-8 items-center justify-center rounded-full ring-1 ring-inset transition";
  return (
    <div className={cn("flex shrink-0 items-center gap-1.5", className)}>
      {status !== "ACTIVE" && <StatusPill status={status} />}
      {digits ? (
        <>
          <a href={`tel:${digits}`} title={`Call ${mobile}`} className={cn(btn, "bg-brand-50 text-brand-600 ring-brand-100 hover:bg-brand-100")}>
            <Phone className="h-3.5 w-3.5" />
          </a>
          <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" title="WhatsApp" className={cn(btn, "bg-emerald-50 text-emerald-600 ring-emerald-100 hover:bg-emerald-100")}>
            <MessageCircle className="h-3.5 w-3.5" />
          </a>
        </>
      ) : (
        !compact && <span className="text-[11px] text-muted">No mobile yet</span>
      )}
    </div>
  );
}

/** Committee detail: term, counts and the full member list (office bearers first), plus its meetings. */
export default async function CommitteeView({ params, searchParams }: PageProps<"/o/[slug]/admin/committees/[id]">) {
  const { slug, id } = await params;
  const q = await searchParams;
  const { org, can } = await requireOrgAdmin(slug, "committees");
  const c = await db.committee.findFirst({
    where: { id: Number(id) || 0, orgId: org.id },
    include: {
      members: { include: { member: { select: { id: true, name: true, membershipCode: true, mobile: true, photoFileId: true, status: true } } }, orderBy: { id: "asc" } },
      meetings: { where: ACTIVE, orderBy: [{ date: "desc" }, { startTime: "desc" }], take: 8, select: { id: true, title: true, date: true, startTime: true, venue: true, status: true } },
      _count: { select: { meetings: { where: ACTIVE } } },
    },
  });
  if (!c) notFound();

  const base = `/o/${slug}/admin`;
  const today = todayUTC();
  const active = c.isActive && c.toDate >= today;
  const canEdit = can("committees:edit");
  const canMeet = can("meetings:create");
  const search = (sp(q, "q") ?? "").trim();
  const term = search.toLowerCase();

  const sorted = [...c.members].sort((a, b) => designationRank(a.designation) - designationRank(b.designation));
  const bearers = sorted.filter((m) => designationRank(m.designation) < 9).length;
  const list = term
    ? sorted.filter((m) => [m.member.name, m.member.membershipCode, m.member.mobile, m.designation].some((v) => v.toLowerCase().includes(term)))
    : sorted;
  const leads = list.filter((m) => designationRank(m.designation) < 9);
  const rest = list.filter((m) => designationRank(m.designation) >= 9);
  const upcoming = c.meetings.filter((m) => m.status === "SCHEDULED" && m.date >= today).length;

  return (
    <>
      <PageHeader
        title={c.name}
        subtitle={c.description || "Committee"}
        back={{ href: `${base}/committees`, label: "Committees" }}
        actions={
          (canEdit || canMeet) && (
            <div className="flex flex-wrap gap-2">
              {canEdit && (
                <LinkButton href={`${base}/committees/${c.id}/edit`} variant="outline">
                  <Pencil className="h-4 w-4" /> Edit
                </LinkButton>
              )}
              {canMeet && (
                <LinkButton href={`${base}/meetings/new?committee=${c.id}`}>
                  <CalendarClock className="h-4 w-4" /> Schedule Meeting
                </LinkButton>
              )}
            </div>
          )
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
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

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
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
                  canEdit && (
                    <LinkButton href={`${base}/committees/${c.id}/edit`} size="sm">
                      <Pencil className="h-4 w-4" /> Add members
                    </LinkButton>
                  )
                }
              />
            ) : list.length === 0 ? (
              <EmptyState icon={Users} title="No members match" text="Try a different name, ID, mobile or role." />
            ) : (
              <div className="space-y-6">
                {leads.length > 0 && (
                  <section>
                    <GroupTitle icon={Crown} label="Office Bearers" count={leads.length} />
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {leads.map((m) => {
                        const tone = roleTone(m.designation);
                        const [en, ml] = splitRole(m.designation);
                        return (
                          <div key={m.id} className="group relative overflow-hidden rounded-2xl border border-line/70 bg-white text-center shadow-card transition duration-300 hover:-translate-y-0.5 hover:shadow-lift">
                            <span className={cn("absolute inset-x-0 top-0 h-[68px] bg-linear-to-br", TONES[tone].bar)} />
                            <span className="absolute inset-x-0 top-0 h-[68px] bg-[radial-gradient(circle_at_20%_0%,rgba(255,255,255,.35),transparent_60%)]" />
                            <Link href={`${base}/members/${m.member.id}`} className="relative mx-auto mt-6 block w-fit rounded-full bg-white p-1 shadow-md">
                              <Avatar src={fileUrl(m.member.photoFileId)} name={m.member.name} size={84} />
                            </Link>
                            <div className="px-4 pb-4 pt-2">
                              <Link href={`${base}/members/${m.member.id}`} className="block truncate text-[15px] font-bold text-ink hover:text-brand-600">
                                {m.member.name}
                              </Link>
                              <div className="font-mono text-[11px] text-muted">{m.member.membershipCode}</div>
                              <div className={cn("mt-2.5 inline-flex max-w-full items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold", TONES[tone].soft)}>
                                <Crown className="h-3 w-3 shrink-0" />
                                <span className="truncate">{en}</span>
                              </div>
                              {ml && <div className="mt-1 truncate text-[11px] text-muted">{ml}</div>}
                              <Contact mobile={m.member.mobile} status={m.member.status} className="mt-3 justify-center border-t border-line/70 pt-3" />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}

                {rest.length > 0 && (
                  <section>
                    <GroupTitle icon={Users} label={leads.length ? "Members" : "All Members"} count={rest.length} />
                    <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                      {rest.map((m) => {
                        const [en, ml] = splitRole(m.designation);
                        return (
                          <div key={m.id} className="flex items-center gap-3 rounded-2xl border border-line/70 bg-white p-3 transition hover:border-brand-200 hover:bg-brand-50/30 hover:shadow-card">
                            <Link href={`${base}/members/${m.member.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                              <Avatar src={fileUrl(m.member.photoFileId)} name={m.member.name} size={48} />
                              <span className="min-w-0">
                                <span className="flex items-baseline gap-2">
                                  <span className="truncate font-semibold text-ink">{m.member.name}</span>
                                  <span className="shrink-0 font-mono text-[10px] text-muted">{m.member.membershipCode}</span>
                                </span>
                                <span className="block truncate text-xs font-semibold text-brand-600">{en}</span>
                                {ml && <span className="block truncate text-[11px] text-muted">{ml}</span>}
                              </span>
                            </Link>
                            <Contact mobile={m.member.mobile} status={m.member.status} compact />
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}
              </div>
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
