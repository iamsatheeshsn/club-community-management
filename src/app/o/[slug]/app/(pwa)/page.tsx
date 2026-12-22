import Link from "next/link";
import QRCode from "qrcode";
import { BadgeCheck, BookOpen, CalendarClock, CalendarDays, ChevronRight, Contact, CreditCard, MapPin, Megaphone, MessagesSquare, User, Users, UsersRound, Vote, Wallet } from "lucide-react";
import { NewBadge, NewContent } from "@/components/new-content";
import { PushBanner } from "@/components/push-controls";
import { Avatar, Pill } from "@/components/ui";
import { pushPublicKey } from "@/lib/push";
import { requireMember } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { eventPhase } from "@/lib/domain";
import { fmtDate, inr, toNum, todayUTC } from "@/lib/format";
import { fileUrl } from "@/lib/storage";
import { pollWhere } from "@/lib/member-data";
import { newCounts } from "@/lib/new-content";
import { thumbUrl } from "@/lib/image-rules";

export const metadata = { title: "Home" };

const TILES = [
  { href: "profile", label: "My Profile", icon: User, cls: "from-violet-500 to-indigo-500" },
  { href: "directory", label: "Directory", icon: Contact, cls: "from-fuchsia-500 to-purple-600" },
  { href: "events", label: "Events", icon: CalendarDays, cls: "from-emerald-400 to-green-500" },
  { href: "notices", label: "Notices", icon: Megaphone, cls: "from-amber-400 to-orange-500" },
  { href: "meetings", label: "Meetings", icon: CalendarClock, cls: "from-orange-400 to-red-500" },
  { href: "polls", label: "Polls", icon: Vote, cls: "from-violet-500 to-fuchsia-600" },
  { href: "forums", label: "Discussions", icon: MessagesSquare, cls: "from-sky-400 to-indigo-500" },
  { href: "committees", label: "Committees", icon: UsersRound, cls: "from-teal-400 to-emerald-600" },
  { href: "membership", label: "Membership", icon: BadgeCheck, cls: "from-sky-400 to-blue-600" },
  { href: "payments", label: "Payments", icon: Wallet, cls: "from-rose-400 to-pink-500" },
  { href: "ledger", label: "Ledger", icon: BookOpen, cls: "from-cyan-500 to-sky-600", ledger: true },
];

export default async function MemberHome({ params }: PageProps<"/o/[slug]/app">) {
  const { slug } = await params;
  const { org, member } = await requireMember(slug);
  const base = `/o/${slug}/app`;
  const today = todayUTC();
  const [qr, events, invites, category, publicKey, openPolls, fresh] = await Promise.all([
    QRCode.toDataURL(`${org.slug}:${member.membershipCode}`, { margin: 1, width: 160, color: { dark: "#0b1f4d", light: "#ffffff" } }),
    db.event.findMany({ where: { orgId: org.id, toDate: { gte: today } }, orderBy: { fromDate: "asc" }, take: 3, include: { registrations: { where: { memberId: member.id, deactivatedAt: null } } } }),
    db.meetingInvitee.findMany({
      where: { memberId: member.id, response: null, meeting: { orgId: org.id, status: "SCHEDULED", date: { gte: today }, responseMode: { not: "NONE" } } },
      include: { meeting: true },
      orderBy: { meeting: { date: "asc" } },
    }),
    member.categoryId ? db.memberCategory.findUnique({ where: { id: member.categoryId } }) : null,
    pushPublicKey(),
    pollWhere(org.id, member).then((w) =>
      db.poll.findMany({ where: { ...w, closedAt: null, endDate: { gte: today }, votes: { none: { memberId: member.id } } }, orderBy: { endDate: "asc" }, take: 5, select: { id: true, question: true, endDate: true } }),
    ),
    newCounts(member),
  ]);
  const valid = member.status === "ACTIVE" && (!member.validTill || member.validTill >= today);

  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-navy-950 via-brand-700 to-violet-600 p-4 text-white shadow-xl shadow-brand-900/25">
        <div className="bg-dots-white absolute inset-0 opacity-60 [mask-image:linear-gradient(135deg,black,transparent_70%)]" />
        <span className="glow-orb -right-10 -top-10 h-40 w-40 bg-sky-400/40" />
        <span className="glow-orb -bottom-16 left-6 h-36 w-36 bg-fuchsia-500/30" />
        <div className="relative flex items-center gap-3">
          <Avatar src={fileUrl(member.photoFileId)} name={member.name} size={52} className="shadow-lg ring-4 ring-white/25" />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] text-blue-100">{org.tagline ? org.tagline : "Welcome back,"}</p>
            <h1 className="line-clamp-2 [overflow-wrap:anywhere] text-lg font-extrabold leading-tight tracking-tight">{member.name}</h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <span className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${valid ? "bg-emerald-400/90 text-emerald-950" : "bg-rose-400/90 text-rose-950"}`}>
                <span className="h-1.5 w-1.5 rounded-full bg-current" /> {valid ? "ACTIVE" : member.status}
              </span>
              {category && <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset ring-white/20">{category.name}</span>}
            </div>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="Member QR code" className="h-16 w-16 rounded-xl bg-white p-1 shadow-lg" />
        </div>
        <div className="relative mt-3 flex items-end justify-between border-t border-white/15 pt-2.5">
                    <div>
            <p className="text-[10px] uppercase tracking-wider text-blue-100/70">Member ID</p>
            <p className="font-mono text-sm font-bold tracking-widest">{member.membershipCode}</p>
          </div>
          {member.validTill && (
            <div className="text-right">
              <p className="text-[10px] uppercase tracking-wider text-blue-100/70">Valid till</p>
              <p className="text-sm font-bold">{fmtDate(member.validTill)}</p>
            </div>
          )}
        </div>
      </div>

      {org.pushEnabled && <PushBanner slug={slug} publicKey={publicKey} />}

      {invites.length > 0 && (
        <Link href={`${base}/meetings/${invites[0].meetingId}`} className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 to-orange-50 p-4 shadow-sm">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-md shadow-amber-500/30">
            <Users className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1 text-sm">
            <div className="font-semibold text-amber-900">Meeting invitation{invites.length > 1 ? `s (${invites.length})` : ""}</div>
            <div className="line-clamp-2 text-amber-800">
              {invites[0].meeting.title} · {fmtDate(invites[0].meeting.date)}
            </div>
          </div>
          <span className="shrink-0 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 px-3 py-1 text-xs font-bold text-white shadow">Respond</span>
        </Link>
      )}

      {openPolls.length > 0 && (
        <Link href={`${base}/polls/${openPolls[0].id}`} className="relative flex items-center gap-3 overflow-hidden rounded-2xl bg-gradient-to-r from-violet-600 to-indigo-600 p-4 text-white shadow-lg shadow-violet-600/25">
          <span className="glow-orb -right-6 -top-8 h-24 w-24 bg-fuchsia-400/40" />
          <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/20 ring-1 ring-inset ring-white/30">
            <Vote className="h-5 w-5" />
          </span>
          <div className="relative min-w-0 flex-1 text-sm">
            <div className="font-bold">{openPolls.length > 1 ? `${openPolls.length} polls need your vote` : "A poll needs your vote"}</div>
            <div className="line-clamp-1 text-violet-100">{openPolls[0].question}</div>
          </div>
          <span className="relative shrink-0 rounded-full bg-white px-3 py-1 text-xs font-extrabold text-violet-700 shadow">Vote</span>
        </Link>
      )}

      <NewContent url={`${base}/new-content`} initial={fresh}>
        <div className="grid grid-cols-3 gap-2">
          {TILES.filter((t) => !t.ledger || org.ledgerVisibleToMembers).map((t) => (
            <Link key={t.href} href={`${base}/${t.href}`} className="relative flex flex-col items-center gap-1.5 rounded-2xl bg-white/90 p-2.5 shadow-card ring-1 ring-line/50 backdrop-blur transition active:scale-95">
              <span className={`flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-lg ${t.cls}`}>
                <t.icon className="h-[18px] w-[18px]" />
              </span>
              <span className="text-[11px] font-semibold text-navy-900">{t.label}</span>
              <NewBadge module={t.href} />
            </Link>
          ))}
        </div>
      </NewContent>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-extrabold tracking-tight text-navy-900">Upcoming Events</h2>
          <Link href={`${base}/events`} className="rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">
            View all
          </Link>
        </div>
        <div className="space-y-3">
          {events.length === 0 && <p className="rounded-2xl bg-white p-3 text-sm text-muted">No upcoming events.</p>}
          {events.map((e) => {
            const reg = e.registrations[0];
            const open = eventPhase(e, today) === "OPEN";
            return (
              <Link key={e.id} href={`${base}/events/${e.id}`} className="flex gap-3 rounded-2xl bg-white p-3 shadow-card ring-1 ring-line/50 transition active:scale-[0.98]">
                {e.bannerFileId ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={thumbUrl(fileUrl(e.bannerFileId)!, 64)} alt="" loading="lazy" className="h-16 w-16 shrink-0 rounded-xl object-cover" />
                ) : (
                  <span className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-violet-600 text-white shadow-md shadow-brand-500/30">
                    <span className="text-xl font-extrabold leading-none">{e.fromDate.getUTCDate()}</span>
                    <span className="text-[11px] font-semibold uppercase text-blue-100">{e.fromDate.toLocaleString("en-IN", { month: "short", timeZone: "UTC" })}</span>
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <div className="line-clamp-2 [overflow-wrap:anywhere] font-semibold leading-snug text-navy-900">{e.name}</div>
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
                      <Pill tone={reg.paymentStatus === "PAID" ? "green" : "amber"}>{reg.paymentStatus === "PAID" ? "Registered" : "Not Paid"}</Pill>
                    ) : open ? (
                      <span className="rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 px-3 py-1 text-xs font-bold text-white shadow shadow-emerald-500/30">Register</span>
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

      <Link href={`${base}/payments`} className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-card ring-1 ring-line/50">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
          <CreditCard className="h-5 w-5" />
        </span>
        <span className="flex-1 text-sm font-semibold text-navy-900">My Payments & Receipts</span>
        <ChevronRight className="h-4 w-4 text-muted" />
      </Link>
    </div>
  );
}
