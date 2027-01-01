import Link from "next/link";
import { Clock, MapPin } from "lucide-react";
import { MobileTitle } from "@/components/mobile-shell";
import { NewDot } from "@/components/new-content";
import { Tabs, sp, Pagination, paginate } from "@/components/list-tools";
import { Pill } from "@/components/ui";
import { requireMember } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { eventPhase } from "@/lib/domain";
import { fmtDate, inr, toNum, todayUTC } from "@/lib/format";
import { fileUrl } from "@/lib/storage";
import { newIds } from "@/lib/new-content";
import { thumbUrl } from "@/lib/image-rules";

export const metadata = { title: "Events" };

export default async function MemberEvents({ params, searchParams }: PageProps<"/o/[slug]/app/events">) {
  const { slug } = await params;
  const q = await searchParams;
  const { org, member } = await requireMember(slug);
  const base = `/o/${slug}/app/events`;
  const today = todayUTC();
  const tab = sp(q, "tab") ?? "upcoming";
  const events = await db.event.findMany({
    where: { orgId: org.id, ...(tab === "past" ? { toDate: { lt: today } } : tab === "mine" ? { registrations: { some: { memberId: member.id, deactivatedAt: null } } } : { toDate: { gte: today } }) },
    orderBy: { fromDate: tab === "past" ? "desc" : "asc" },
    include: { registrations: { where: { memberId: member.id, deactivatedAt: null } }, _count: { select: { registrations: { where: { deactivatedAt: null } } } } },
    take: 50,
  });
  const fresh = await newIds("events", member);
  const pgEvents = paginate(events, q, 6);
  return (
    <>
      <MobileTitle title="Events">
        <Tabs
          items={[
            { href: base, label: "Upcoming", active: tab === "upcoming" },
            { href: `${base}?tab=mine`, label: "Registered", active: tab === "mine" },
            { href: `${base}?tab=past`, label: "Past", active: tab === "past" },
          ]}
        />
      </MobileTitle>
      <div className="space-y-4">
        {events.length === 0 && <p className="rounded-2xl bg-white p-5 text-center text-sm text-muted">No events here.</p>}
        {pgEvents.items.map((e) => {
          const reg = e.registrations[0];
          const ph = eventPhase(e, today);
          return (
            <Link key={e.id} href={`${base}/${e.id}`} className="block overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-line/50 transition active:scale-[0.98]">
              {e.bannerFileId ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={thumbUrl(fileUrl(e.bannerFileId)!, 400, "width")} alt="" loading="lazy" className="h-36 w-full object-cover" />
              ) : (
                <div className="relative flex h-24 items-end justify-between overflow-hidden bg-linear-to-br from-navy-900 via-brand-600 to-sky-500 p-4 text-white">
                  <div className="bg-dots-white absolute inset-0 [mask-image:linear-gradient(to_left,black,transparent)]" />
                  <span className="glow-orb -right-6 -top-8 h-28 w-28 bg-violet-400/40" />
                  <span className="relative rounded-full bg-white/15 px-3 py-1 text-xs font-semibold ring-1 ring-inset ring-white/25 backdrop-blur">{e.eventType ?? "Event"}</span>
                  <span className="relative flex flex-col items-center rounded-xl bg-white/95 px-3 py-1 text-navy-900 shadow-lg">
                    <span className="text-lg font-extrabold leading-none">{e.fromDate.getUTCDate()}</span>
                    <span className="text-[10px] font-bold uppercase text-brand-600">{e.fromDate.toLocaleString("en-IN", { month: "short", timeZone: "UTC" })}</span>
                  </span>
                </div>
              )}
              <div className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-bold text-navy-900">
                    <NewDot show={fresh.has(e.id)} />
                    {e.name}
                  </h3>
                  <span className="shrink-0 text-sm font-bold text-brand-700">{toNum(e.amount) ? inr(e.amount) : "Free"}</span>
                </div>
                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
                  {(e.regStart || e.regEnd) && (
                    <span className="flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" /> Registration {fmtDate(e.regStart) || "now"} – {fmtDate(e.regEnd) || "event day"}
                    </span>
                  )}
                  {e.venue && (
                    <span className="flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" /> {e.venue}
                    </span>
                  )}
                </div>
                <div className="mt-3 flex items-center justify-between">
                  <span className="text-xs text-muted">{e._count.registrations} registered</span>
                  {reg ? (
                    <Pill tone={reg.paymentStatus === "PAID" ? "green" : "amber"}>{reg.paymentStatus === "PAID" ? "Registered ✓" : "Not Paid"}</Pill>
                  ) : ph === "OPEN" ? (
                    <span className="rounded-full bg-emerald-500 px-4 py-1.5 text-xs font-bold text-white">Register</span>
                  ) : (
                    <Pill tone="slate">{ph === "COMPLETED" ? "Completed" : ph === "UPCOMING" ? `Opens ${fmtDate(e.regStart)}` : "Closed"}</Pill>
                  )}
                </div>
              </div>
            </Link>
          );
        })}
      </div>
      <Pagination compact base={`/o/${slug}/app/events`} params={q} total={pgEvents.total} page={pgEvents.page} size={pgEvents.size} noun="events" />
    </>
  );
}
