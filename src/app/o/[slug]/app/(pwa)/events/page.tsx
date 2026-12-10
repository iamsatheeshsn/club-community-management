import Link from "next/link";
import { CalendarDays, MapPin } from "lucide-react";
import { MobileTitle } from "@/components/mobile-shell";
import { Tabs, sp } from "@/components/list-tools";
import { Pill } from "@/components/ui";
import { requireMember } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { eventPhase } from "@/lib/domain";
import { fmtDate, inr, toNum, todayUTC } from "@/lib/format";
import { fileUrl } from "@/lib/storage";

export const metadata = { title: "Events" };

export default async function MemberEvents({ params, searchParams }: PageProps<"/o/[slug]/app/events">) {
  const { slug } = await params;
  const q = await searchParams;
  const { org, member } = await requireMember(slug);
  const base = `/o/${slug}/app/events`;
  const today = todayUTC();
  const tab = sp(q, "tab") ?? "upcoming";
  const events = await db.event.findMany({
    where: { orgId: org.id, ...(tab === "past" ? { toDate: { lt: today } } : tab === "mine" ? { registrations: { some: { memberId: member.id } } } : { toDate: { gte: today } }) },
    orderBy: { fromDate: tab === "past" ? "desc" : "asc" },
    include: { registrations: { where: { memberId: member.id } }, _count: { select: { registrations: true } } },
    take: 50,
  });
  return (
    <>
      <MobileTitle title="Events" />
      <div className="mb-4">
        <Tabs
          items={[
            { href: base, label: "Upcoming", active: tab === "upcoming" },
            { href: `${base}?tab=mine`, label: "Registered", active: tab === "mine" },
            { href: `${base}?tab=past`, label: "Past", active: tab === "past" },
          ]}
        />
      </div>
      <div className="space-y-4">
        {events.length === 0 && <p className="rounded-2xl bg-white p-6 text-center text-sm text-muted">No events here.</p>}
        {events.map((e) => {
          const reg = e.registrations[0];
          const ph = eventPhase(e, today);
          return (
            <Link key={e.id} href={`${base}/${e.id}`} className="block overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-line/60">
              {e.bannerFileId ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={fileUrl(e.bannerFileId)!} alt="" className="h-36 w-full object-cover" />
              ) : (
                <div className="flex h-24 items-end bg-gradient-to-r from-brand-600 to-sky-500 p-4 text-sm font-semibold text-white">{e.eventType ?? "Event"}</div>
              )}
              <div className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-bold text-navy-900">{e.name}</h3>
                  <span className="shrink-0 text-sm font-bold text-brand-700">{toNum(e.amount) ? inr(e.amount) : "Free"}</span>
                </div>
                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
                  <span className="flex items-center gap-1">
                    <CalendarDays className="h-3.5 w-3.5" /> {fmtDate(e.fromDate)}
                    {e.toDate > e.fromDate && ` – ${fmtDate(e.toDate)}`}
                  </span>
                  {e.venue && (
                    <span className="flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" /> {e.venue}
                    </span>
                  )}
                </div>
                <div className="mt-3 flex items-center justify-between">
                  <span className="text-xs text-muted">{e._count.registrations} registered</span>
                  {reg ? (
                    <Pill tone={reg.paymentStatus === "PAID" ? "green" : "amber"}>{reg.paymentStatus === "PAID" ? "Registered ✓" : reg.paymentStatus === "PENDING_VERIFICATION" ? "Payment verifying" : "Payment due"}</Pill>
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
    </>
  );
}
