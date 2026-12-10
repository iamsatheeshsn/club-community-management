import Link from "next/link";
import QRCode from "qrcode";
import { BadgeCheck, CalendarDays, ChevronRight, CreditCard, LayoutGrid, MapPin, Megaphone, User, Users, Wallet } from "lucide-react";
import { Avatar, Pill } from "@/components/ui";
import { requireMember } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { eventPhase } from "@/lib/domain";
import { fmtDate, inr, toNum, todayUTC } from "@/lib/format";
import { fileUrl } from "@/lib/storage";

export const metadata = { title: "Home" };

const TILES = [
  { href: "profile", label: "My Profile", icon: User, cls: "from-violet-500 to-indigo-500" },
  { href: "events", label: "Events", icon: CalendarDays, cls: "from-emerald-400 to-green-500" },
  { href: "notices", label: "Notices", icon: Megaphone, cls: "from-amber-400 to-orange-500" },
  { href: "membership", label: "Membership", icon: BadgeCheck, cls: "from-sky-400 to-blue-600" },
  { href: "payments", label: "Payments", icon: Wallet, cls: "from-rose-400 to-pink-500" },
  { href: "more", label: "More", icon: LayoutGrid, cls: "from-slate-500 to-slate-700" },
];

export default async function MemberHome({ params }: PageProps<"/o/[slug]/app">) {
  const { slug } = await params;
  const { org, member } = await requireMember(slug);
  const base = `/o/${slug}/app`;
  const today = todayUTC();
  const [qr, events, invites, category] = await Promise.all([
    QRCode.toDataURL(`${org.slug}:${member.membershipCode}`, { margin: 1, width: 160, color: { dark: "#0b1f4d", light: "#ffffff" } }),
    db.event.findMany({ where: { orgId: org.id, toDate: { gte: today } }, orderBy: { fromDate: "asc" }, take: 3, include: { registrations: { where: { memberId: member.id } } } }),
    db.meetingInvitee.findMany({
      where: { memberId: member.id, response: null, meeting: { orgId: org.id, status: "SCHEDULED", date: { gte: today }, responseMode: { not: "NONE" } } },
      include: { meeting: true },
      orderBy: { meeting: { date: "asc" } },
    }),
    member.categoryId ? db.memberCategory.findUnique({ where: { id: member.categoryId } }) : null,
  ]);
  const valid = member.status === "ACTIVE" && (!member.validTill || member.validTill >= today);

  return (
    <div className="space-y-5">
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-navy-900 via-brand-700 to-brand-500 p-5 text-white shadow-lg">
        <div className="absolute -right-8 -top-8 h-32 w-32 rounded-full bg-white/10" />
        <div className="relative flex items-center gap-4">
          <Avatar src={fileUrl(member.photoFileId)} name={member.name} size={64} className="ring-4 ring-white/30" />
          <div className="min-w-0 flex-1">
            <p className="text-xs text-blue-100">Welcome back,</p>
            <h1 className="truncate text-lg font-bold">{member.name}</h1>
            <p className="text-xs text-blue-100">Member ID: {member.membershipCode}</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${valid ? "bg-emerald-400/90 text-emerald-950" : "bg-rose-400/90 text-rose-950"}`}>{valid ? "ACTIVE" : member.status}</span>
              {category && <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-semibold">{category.name}</span>}
            </div>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="Member QR code" className="h-20 w-20 rounded-xl bg-white p-1" />
        </div>
        {member.validTill && <p className="relative mt-3 text-xs text-blue-100">Valid till {fmtDate(member.validTill)}</p>}
      </div>

      {invites.length > 0 && (
        <Link href={`${base}/meetings/${invites[0].meetingId}`} className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <Users className="h-5 w-5 shrink-0 text-amber-600" />
          <div className="min-w-0 flex-1 text-sm">
            <div className="font-semibold text-amber-900">Meeting invitation{invites.length > 1 ? `s (${invites.length})` : ""}</div>
            <div className="truncate text-amber-800">
              {invites[0].meeting.title} · {fmtDate(invites[0].meeting.date)}
            </div>
          </div>
          <span className="rounded-full bg-amber-500 px-3 py-1 text-xs font-bold text-white">Respond</span>
        </Link>
      )}

      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-sky-500 to-indigo-600 p-5 text-white">
        {org.bannerFileId && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={fileUrl(org.bannerFileId)!} alt="" className="absolute inset-0 h-full w-full object-cover opacity-40" />
        )}
        <div className="relative">
          <p className="text-xs font-semibold uppercase tracking-wider text-sky-100">Your Club</p>
          <h2 className="mt-1 text-xl font-extrabold">{org.name}</h2>
          <p className="mt-1 text-sm text-sky-50">{org.tagline || "Stronger together — a vibrant community."}</p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        {TILES.map((t) => (
          <Link key={t.href} href={`${base}/${t.href}`} className="flex flex-col items-center gap-2 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-line/60 active:scale-95">
            <span className={`flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow ${t.cls}`}>
              <t.icon className="h-6 w-6" />
            </span>
            <span className="text-xs font-semibold text-navy-900">{t.label}</span>
          </Link>
        ))}
      </div>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-bold text-navy-900">Upcoming Events</h2>
          <Link href={`${base}/events`} className="text-xs font-semibold text-brand-600">
            View all
          </Link>
        </div>
        <div className="space-y-3">
          {events.length === 0 && <p className="rounded-2xl bg-white p-4 text-sm text-muted">No upcoming events.</p>}
          {events.map((e) => {
            const reg = e.registrations[0];
            const open = eventPhase(e, today) === "OPEN";
            return (
              <Link key={e.id} href={`${base}/events/${e.id}`} className="flex gap-3 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-line/60">
                {e.bannerFileId ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={fileUrl(e.bannerFileId)!} alt="" className="h-20 w-20 shrink-0 rounded-xl object-cover" />
                ) : (
                  <span className="flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                    <span className="text-2xl font-extrabold leading-none">{e.fromDate.getUTCDate()}</span>
                    <span className="text-[11px] font-semibold uppercase">{e.fromDate.toLocaleString("en-IN", { month: "short", timeZone: "UTC" })}</span>
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold text-navy-900">{e.name}</div>
                  <div className="mt-0.5 flex items-center gap-1 text-xs text-muted">
                    <CalendarDays className="h-3.5 w-3.5" /> {fmtDate(e.fromDate)}
                  </div>
                  {e.venue && (
                    <div className="flex items-center gap-1 text-xs text-muted">
                      <MapPin className="h-3.5 w-3.5" /> {e.venue}
                    </div>
                  )}
                  <div className="mt-1.5 flex items-center justify-between">
                    <span className="text-xs font-bold text-navy-900">{toNum(e.amount) ? inr(e.amount) : "Free"}</span>
                    {reg ? (
                      <Pill tone={reg.paymentStatus === "PAID" ? "green" : "amber"}>{reg.paymentStatus === "PAID" ? "Registered" : reg.paymentStatus === "PENDING_VERIFICATION" ? "Verifying" : "Payment due"}</Pill>
                    ) : open ? (
                      <span className="rounded-full bg-emerald-500 px-3 py-1 text-xs font-bold text-white">Register</span>
                    ) : (
                      <Pill tone="slate">Closed</Pill>
                    )}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <Link href={`${base}/payments`} className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-line/60">
        <CreditCard className="h-5 w-5 text-brand-600" />
        <span className="flex-1 text-sm font-semibold text-navy-900">My Payments & Receipts</span>
        <ChevronRight className="h-4 w-4 text-muted" />
      </Link>
    </div>
  );
}
