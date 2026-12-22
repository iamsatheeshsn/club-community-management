import Link from "next/link";
import { CalendarDays, CalendarRange, IndianRupee, MapPin, Plus, Ticket, Users } from "lucide-react";
import { DeactivatedBanner, DeactivatedTag, DeactivatedToggle, ReactivateButton, showingDeactivated } from "@/components/deactivated";
import { FilterBar, FilterSelect, Pagination, pageOf, sp } from "@/components/list-tools";
import { Card, EmptyState, LinkButton, MiniStat, PageHeader, Pill, StatusPill, Table, Td, Th } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { ACTIVE, ONLY_DEACTIVATED } from "@/lib/deactivate";
import { eventPhase } from "@/lib/domain";
import { fmtDate, inr, toNum, todayUTC } from "@/lib/format";
import { fileUrl } from "@/lib/storage";
import type { Prisma } from "@/generated/prisma/client";
import { thumbUrl } from "@/lib/image-rules";

export const metadata = { title: "Events" };

export default async function EventsPage({ params, searchParams }: PageProps<"/o/[slug]/admin/events">) {
  const { slug } = await params;
  const q = await searchParams;
  const { org, can } = await requireOrgAdmin(slug, "events");
  const base = `/o/${slug}/admin/events`;
  const today = todayUTC();
  const when = sp(q, "when");
  const search = sp(q, "q") ?? "";
  const off = showingDeactivated(q);
  const where: Prisma.EventWhereInput = {
    orgId: org.id,
    ...(when === "upcoming" ? { toDate: { gte: today } } : when === "completed" ? { toDate: { lt: today } } : {}),
    ...(search ? { OR: [{ name: { contains: search } }, { code: { contains: search } }, { venue: { contains: search } }] } : {}),
    ...(off ? ONLY_DEACTIVATED : {}),
  };
  const { page, size, skip, take } = pageOf(q, 10);
  const [total, events, upcoming, allCount, regCount, collected, pending, offCount] = await Promise.all([
    db.event.count({ where }),
    db.event.findMany({ where, orderBy: { fromDate: "desc" }, skip, take, include: { registrations: { where: ACTIVE, select: { paymentStatus: true, referenceNo: true } } } }),
    db.event.findMany({ where: { orgId: org.id, toDate: { gte: today } }, orderBy: { fromDate: "asc" }, take: 4, include: { _count: { select: { registrations: { where: ACTIVE } } } } }),
    db.event.count({ where: { orgId: org.id } }),
    db.eventRegistration.count({ where: { orgId: org.id } }),
    db.transaction.aggregate({ where: { orgId: org.id, source: "EVENT" }, _sum: { amount: true } }),
    db.eventRegistration.count({ where: { orgId: org.id, paymentStatus: "UNPAID", referenceNo: { not: null } } }),
    db.event.count({ where: { orgId: org.id, ...ONLY_DEACTIVATED } }),
  ]);
  const featured = upcoming[0];

  return (
    <>
      <PageHeader
        title="Events"
        subtitle="Plan events, manage registrations and payments."
        actions={
          can("events:create") && (
            <LinkButton href={`${base}/new`}>
              <Plus className="h-4 w-4" /> Create Event
            </LinkButton>
          )
        }
      >
        {featured && (
          <Link href={`${base}/${featured.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl bg-white/10 px-3 py-2 text-xs ring-1 ring-inset ring-white/20 transition hover:bg-white/15">
            <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-950">Next event</span>
            <span className="text-sm font-bold">{featured.name}</span>
            <span className="flex items-center gap-1 text-white/80">
              <CalendarDays className="h-3.5 w-3.5" /> {fmtDate(featured.fromDate)}
              {featured.toDate > featured.fromDate && ` – ${fmtDate(featured.toDate)}`}
            </span>
            {featured.venue && (
              <span className="flex items-center gap-1 text-white/80">
                <MapPin className="h-3.5 w-3.5" /> {featured.venue}
              </span>
            )}
            <span className="flex items-center gap-1 text-white/80">
              <Users className="h-3.5 w-3.5" /> {featured._count.registrations} registered
            </span>
            <span className="ml-auto rounded-full bg-emerald-400 px-2.5 py-0.5 font-bold text-emerald-950">{toNum(featured.amount) ? inr(featured.amount) : "Free"} · View →</span>
          </Link>
        )}
      </PageHeader>
      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MiniStat icon={CalendarRange} tone="blue" label="Total Events" value={allCount} />
        <MiniStat icon={CalendarDays} tone="green" label="Upcoming" value={upcoming.length} />
        <MiniStat icon={Ticket} tone="violet" label="Registrations" value={regCount} sub={pending ? `${pending} payment screenshot${pending === 1 ? "" : "s"} to check` : undefined} />
        <MiniStat icon={IndianRupee} tone="amber" label="Collected" value={inr(collected._sum.amount)} />
      </div>
      <Card>
        <FilterBar base={base} q={search} qPlaceholder="Search event, code, venue…" extra={can("events:delete") && <DeactivatedToggle base={base} showing={off} count={offCount} />}>
          {off && <input type="hidden" name="deactivated" value="1" />}
          <FilterSelect name="when" label="Show" value={when} options={[{ value: "", label: "All" }, { value: "upcoming", label: "Upcoming" }, { value: "completed", label: "Completed" }]} />
        </FilterBar>
        {off && <DeactivatedBanner what="events" base={base} />}
        <div className="p-4">
          {events.length === 0 ? (
            off ? <EmptyState icon={CalendarDays} title="No deactivated events" /> : <EmptyState icon={CalendarDays} title="No events" text="Create your first event to start taking registrations." />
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
                  {off && can("events:delete") && <Th className="text-right">Actions</Th>}
                </tr>
              </thead>
              <tbody>
                {events.map((e) => {
                  const ph = eventPhase(e, today);
                  const paid = e.registrations.filter((r) => r.paymentStatus === "PAID").length;
                  const verify = e.registrations.filter((r) => r.paymentStatus === "UNPAID" && r.referenceNo).length;
                  return (
                    <tr key={e.id} className="hover:bg-slate-50/60">
                      <Td>
                        {off ? (
                          <div className="flex items-center gap-3">
                            <span className="flex h-10 w-14 items-center justify-center rounded-lg bg-slate-100 text-slate-400">
                              <CalendarDays className="h-5 w-5" />
                            </span>
                            <div>
                              <div className="font-semibold text-muted">{e.name}</div>
                              <div className="text-xs text-muted">{[e.code, e.eventType].filter(Boolean).join(" · ")}</div>
                            </div>
                          </div>
                        ) : (
                        <Link href={`${base}/${e.id}`} className="flex items-center gap-3">
                          {e.bannerFileId ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={thumbUrl(fileUrl(e.bannerFileId)!, 56)} alt="" loading="lazy" className="h-10 w-14 rounded-lg object-cover" />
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
                        )}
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
                            {verify} to check
                          </Pill>
                        )}
                      </Td>
                      <Td>
                        {off ? <DeactivatedTag at={e.deactivatedAt} /> : <StatusPill status={ph} label={ph === "UPCOMING" ? "Reg. not started" : undefined} />}
                      </Td>
                      {off && can("events:delete") && (
                        <Td>
                          <div className="flex justify-end">
                            <ReactivateButton slug={slug} kind="event" id={e.id} />
                          </div>
                        </Td>
                      )}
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
