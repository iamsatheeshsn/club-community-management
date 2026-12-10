import Link from "next/link";
import { CalendarDays, CalendarRange, IndianRupee, MapPin, Plus, Ticket, Users } from "lucide-react";
import { FilterBar, FilterSelect, Pagination, pageOf, sp } from "@/components/list-tools";
import { Card, EmptyState, LinkButton, MiniStat, PageHeader, Pill, StatusPill, Table, Td, Th } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { eventPhase } from "@/lib/domain";
import { fmtDate, inr, toNum, todayUTC } from "@/lib/format";
import { fileUrl } from "@/lib/storage";
import type { Prisma } from "@/generated/prisma/client";

export const metadata = { title: "Events" };

export default async function EventsPage({ params, searchParams }: PageProps<"/o/[slug]/admin/events">) {
  const { slug } = await params;
  const q = await searchParams;
  const { org, can } = await requireOrgAdmin(slug);
  const base = `/o/${slug}/admin/events`;
  const today = todayUTC();
  const when = sp(q, "when");
  const search = sp(q, "q") ?? "";
  const where: Prisma.EventWhereInput = {
    orgId: org.id,
    ...(when === "upcoming" ? { toDate: { gte: today } } : when === "completed" ? { toDate: { lt: today } } : {}),
    ...(search ? { OR: [{ name: { contains: search } }, { code: { contains: search } }, { venue: { contains: search } }] } : {}),
  };
  const { page, size, skip, take } = pageOf(q, 10);
  const [total, events, upcoming, allCount, regCount, collected, pending] = await Promise.all([
    db.event.count({ where }),
    db.event.findMany({ where, orderBy: { fromDate: "desc" }, skip, take, include: { registrations: { select: { paymentStatus: true } } } }),
    db.event.findMany({ where: { orgId: org.id, toDate: { gte: today } }, orderBy: { fromDate: "asc" }, take: 4, include: { _count: { select: { registrations: true } } } }),
    db.event.count({ where: { orgId: org.id } }),
    db.eventRegistration.count({ where: { orgId: org.id } }),
    db.transaction.aggregate({ where: { orgId: org.id, source: "EVENT" }, _sum: { amount: true } }),
    db.eventRegistration.count({ where: { orgId: org.id, paymentStatus: "PENDING_VERIFICATION" } }),
  ]);
  const featured = upcoming[0];

  return (
    <>
      <PageHeader
        title="Events"
        subtitle="Plan events, manage registrations and payments."
        actions={
          can("events:write") && (
            <LinkButton href={`${base}/new`}>
              <Plus className="h-4 w-4" /> Create Event
            </LinkButton>
          )
        }
      />
      {featured && (
        <Link href={`${base}/${featured.id}`} className="relative mb-6 block overflow-hidden rounded-2xl bg-gradient-to-r from-navy-900 via-brand-700 to-brand-500 text-white shadow-lg">
          {featured.bannerFileId && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={fileUrl(featured.bannerFileId)!} alt="" className="absolute inset-0 h-full w-full object-cover opacity-35" />
          )}
          <div className="relative flex flex-wrap items-end justify-between gap-6 p-8">
            <div>
              <Pill tone="amber">Featured · Next event</Pill>
              <h2 className="mt-3 text-3xl font-bold">{featured.name}</h2>
              <div className="mt-3 flex flex-wrap gap-4 text-sm text-blue-100">
                <span className="flex items-center gap-1.5">
                  <CalendarDays className="h-4 w-4" /> {fmtDate(featured.fromDate)}
                  {featured.toDate > featured.fromDate && ` – ${fmtDate(featured.toDate)}`}
                </span>
                {featured.venue && (
                  <span className="flex items-center gap-1.5">
                    <MapPin className="h-4 w-4" /> {featured.venue}
                  </span>
                )}
                <span className="flex items-center gap-1.5">
                  <Users className="h-4 w-4" /> {featured._count.registrations} registered
                </span>
              </div>
            </div>
            <span className="rounded-full bg-emerald-500 px-5 py-2 text-sm font-semibold shadow">{toNum(featured.amount) ? inr(featured.amount) : "Free"} · View</span>
          </div>
        </Link>
      )}
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MiniStat icon={CalendarRange} tone="blue" label="Total Events" value={allCount} />
        <MiniStat icon={CalendarDays} tone="green" label="Upcoming" value={upcoming.length} />
        <MiniStat icon={Ticket} tone="violet" label="Registrations" value={regCount} sub={pending ? `${pending} payments to verify` : undefined} />
        <MiniStat icon={IndianRupee} tone="amber" label="Collected" value={inr(collected._sum.amount)} />
      </div>
      <Card>
        <FilterBar base={base} q={search} qPlaceholder="Search event, code, venue…">
          <FilterSelect name="when" label="Show" value={when} options={[{ value: "", label: "All" }, { value: "upcoming", label: "Upcoming" }, { value: "completed", label: "Completed" }]} />
        </FilterBar>
        <div className="p-5">
          {events.length === 0 ? (
            <EmptyState icon={CalendarDays} title="No events" text="Create your first event to start taking registrations." />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Event</Th>
                  <Th>Dates</Th>
                  <Th>Venue</Th>
                  <Th className="text-right">Fee</Th>
                  <Th>Registrations</Th>
                  <Th>Status</Th>
                </tr>
              </thead>
              <tbody>
                {events.map((e) => {
                  const ph = eventPhase(e, today);
                  const paid = e.registrations.filter((r) => r.paymentStatus === "PAID").length;
                  const verify = e.registrations.filter((r) => r.paymentStatus === "PENDING_VERIFICATION").length;
                  return (
                    <tr key={e.id} className="hover:bg-slate-50/60">
                      <Td>
                        <Link href={`${base}/${e.id}`} className="flex items-center gap-3">
                          {e.bannerFileId ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={fileUrl(e.bannerFileId)!} alt="" className="h-10 w-14 rounded-lg object-cover" />
                          ) : (
                            <span className="flex h-10 w-14 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                              <CalendarDays className="h-5 w-5" />
                            </span>
                          )}
                          <div>
                            <div className="font-semibold hover:text-brand-600">{e.name}</div>
                            <div className="text-xs text-muted">{[e.code, e.eventType].filter(Boolean).join(" · ")}</div>
                          </div>
                        </Link>
                      </Td>
                      <Td className="whitespace-nowrap">
                        {fmtDate(e.fromDate)}
                        {e.toDate > e.fromDate && <span className="text-muted"> – {fmtDate(e.toDate)}</span>}
                      </Td>
                      <Td className="max-w-[180px] truncate">{e.venue}</Td>
                      <Td className="text-right font-semibold">{toNum(e.amount) ? inr(e.amount) : "Free"}</Td>
                      <Td className="text-sm">
                        {e.registrations.length}
                        {toNum(e.amount) > 0 && <span className="text-xs text-muted"> ({paid} paid)</span>}
                        {verify > 0 && (
                          <Pill tone="amber" className="ml-2">
                            {verify} to verify
                          </Pill>
                        )}
                      </Td>
                      <Td>
                        <StatusPill status={ph} label={ph === "UPCOMING" ? "Reg. not started" : undefined} />
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </div>
        <Pagination base={base} params={q} total={total} page={page} size={size} noun="events" />
      </Card>
    </>
  );
}
