import Link from "next/link";
import { ArrowRight, CalendarDays, CalendarPlus, FileText, IndianRupee, Megaphone, ReceiptText, UserPlus, Users, Wallet } from "lucide-react";
import { CommunityScene } from "@/components/auth-layout";
import { Donut } from "@/components/charts";
import { StatCard } from "@/components/stat-card";
import { Card, CardHeader, IconTile, LinkButton, Notice, type Tone } from "@/components/ui";
import { FEATURES } from "@/lib/permissions";
import { requireOrgAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { computeLedger } from "@/lib/domain";
import { addMonths, fmtDate, inr, monthStart, timeAgo, todayUTC } from "@/lib/format";
import { currentFeePlan, currentFy, fyOpening } from "@/lib/org";
import { fileUrl } from "@/lib/storage";
import { thumbUrl } from "@/lib/image-rules";

export const metadata = { title: "Dashboard" };

const ACT: Record<string, { icon: typeof Users; tone: Tone }> = {
  member: { icon: Users, tone: "sky" },
  event: { icon: CalendarDays, tone: "green" },
  payment: { icon: IndianRupee, tone: "violet" },
  notice: { icon: Megaphone, tone: "amber" },
  meeting: { icon: FileText, tone: "blue" },
  finance: { icon: Wallet, tone: "rose" },
};

function pct(now: number, before: number) {
  if (!before) return now ? 100 : 0;
  return Math.round(((now - before) / before) * 100);
}

export default async function DashboardPage({ params, searchParams }: PageProps<"/o/[slug]/admin/dashboard">) {
  const { slug } = await params;
  const q = await searchParams;
  const { org, user, can } = await requireOrgAdmin(slug);
  const deniedKey = typeof q.denied === "string" ? q.denied : undefined;
  const deniedAction = typeof q.action === "string" && ["create", "edit", "delete"].includes(q.action) ? q.action : undefined;
  const deniedLabel = deniedKey ? (FEATURES.find((f) => f.key === deniedKey)?.label ?? "that page") : undefined;
  const denied = deniedLabel && (deniedAction ? `${deniedAction} in ${deniedLabel}` : `open ${deniedLabel}`);
  const base = `/o/${slug}/admin`;
  const today = todayUTC();
  const fy = currentFy(org);
  const months = Array.from({ length: 7 }, (_, i) => addMonths(monthStart(today), i - 6));

  const [members, events, txns, opening, plan, activities, pendingRegs] = await Promise.all([
    db.member.findMany({ where: { orgId: org.id }, select: { status: true, joinedAt: true } }),
    db.event.findMany({ where: { orgId: org.id }, select: { fromDate: true, toDate: true } }),
    db.transaction.findMany({ where: { orgId: org.id, date: { gte: fy.start, lte: fy.end } }, orderBy: [{ date: "asc" }, { id: "asc" }], select: { id: true, date: true, type: true, amount: true, account: true } }),
    fyOpening(org.id, fy.start),
    currentFeePlan(org.id),
    db.activity.findMany({ where: { orgId: org.id }, orderBy: { createdAt: "desc" }, take: 5 }),
    db.eventRegistration.count({ where: { orgId: org.id, paymentStatus: "UNPAID", event: { toDate: { gte: today } } } }),
  ]);
  const pendingFees = plan ? await db.memberFee.count({ where: { orgId: org.id, feePlanId: plan.id, status: "UNPAID" } }) : 0;
  const pendingNow = pendingFees + pendingRegs;

  const total = members.length;
  const counts = {
    active: members.filter((m) => m.status === "ACTIVE").length,
    expired: members.filter((m) => m.status === "EXPIRED" || m.status === "INACTIVE").length,
    pending: members.filter((m) => m.status === "PENDING").length,
  };
  const memberSpark = months.map((m) => members.filter((x) => x.joinedAt < addMonths(m, 1)).length);
  const upcoming = events.filter((e) => e.toDate >= today).length;
  const eventSpark = months.map((m) => events.filter((e) => e.fromDate >= m && e.fromDate < addMonths(m, 1)).length);
  const ledger = computeLedger(txns, opening);
  const balanceSpark = months.map((m) => {
    const end = addMonths(m, 1);
    const rows = ledger.rows.filter((r) => r.date < end);
    return rows.length ? rows[rows.length - 1].balance : ledger.totals.opening;
  });
  const newThisMonth = members.filter((m) => m.joinedAt >= monthStart(today)).length;
  const newLastMonth = members.filter((m) => m.joinedAt >= addMonths(monthStart(today), -1) && m.joinedAt < monthStart(today)).length;
  const firstName = user.name.split(" ")[0];
  const banner = fileUrl(org.bannerFileId);

  // only what this admin user may do (see Settings › Admin Users)
  const quick = [
    { href: `${base}/members/new`, label: "Add Member", icon: UserPlus, tone: "sky" as Tone, ok: can("members:create") },
    { href: `${base}/notices/new`, label: "Create Notice", icon: Megaphone, tone: "violet" as Tone, ok: can("notices:create") },
    { href: `${base}/events/new`, label: "Create Event", icon: CalendarPlus, tone: "green" as Tone, ok: can("events:create") },
    { href: `${base}/finance/income/new`, label: "Record Payment", icon: ReceiptText, tone: "amber" as Tone, ok: can("finance:create") },
  ].filter((x) => x.ok);
  const show = { members: can("members:view"), events: can("events:view"), finance: can("finance:view"), dues: can("fees:view") || can("registrations:view") };

  return (
    <div className="space-y-4">
      {denied && <Notice tone="amber">You don&apos;t have permission to {denied}. Ask an organization administrator if you need access.</Notice>}
      <div className="hero-band rounded-2xl">
        <span className="glow-orb -left-10 -top-16 h-48 w-48 bg-sky-400/25" />
        {banner ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={thumbUrl(banner, 640, "width")} alt="" className="absolute inset-y-0 right-0 h-full w-1/2 object-cover opacity-80 [mask-image:linear-gradient(to_right,transparent,black_40%)]" />
        ) : (
          <CommunityScene className="absolute bottom-0 right-40 hidden h-full w-1/3 text-sky-200/60 md:block" />
        )}
        <div className="relative flex flex-wrap items-center justify-between gap-4 px-4 py-4">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ring-white/20">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-300" /> {org.name}
              <span className="text-white/60">·</span>
              <CalendarDays className="h-3 w-3" />
              {new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date())}
            </span>
            <h1 className="mt-1.5 text-xl font-extrabold tracking-tight sm:text-2xl">Welcome back, {firstName}!</h1>
            <p className="text-xs text-white/75">{org.tagline || "Stronger together: a vibrant community, a brighter future."}</p>
            <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-semibold">
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 ring-1 ring-inset ring-white/15">{counts.active} active members</span>
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 ring-1 ring-inset ring-white/15">{upcoming} upcoming events</span>
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 ring-1 ring-inset ring-white/15">FY {fy.label}</span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {can("members:create") && (
              <LinkButton href={`${base}/members/new`} variant="outline" size="sm">
                <UserPlus className="h-3.5 w-3.5" /> Add Member
              </LinkButton>
            )}
            {show.events && (
              <LinkButton href={`${base}/events`} size="sm">
                View Events <ArrowRight className="h-3.5 w-3.5" />
              </LinkButton>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {show.members && <StatCard icon={Users} tone="violet" label="Total Members" value={total.toLocaleString("en-IN")} trend={pct(newThisMonth, newLastMonth)} spark={memberSpark} />}
        {show.events && <StatCard icon={CalendarDays} tone="green" label="Upcoming Events" value={upcoming} trend={eventSpark[6] - eventSpark[5]} trendLabel={String(Math.abs(eventSpark[6] - eventSpark[5]))} spark={eventSpark} />}
        {show.finance && <StatCard icon={Wallet} tone="amber" label="Total Balance" value={inr(ledger.totals.balance)} trend={pct(balanceSpark[6], balanceSpark[5])} spark={balanceSpark} />}
        {show.dues && <StatCard icon={ReceiptText} tone="sky" label="Not Paid" value={pendingNow} spark={months.map((_, i) => Math.max(0, pendingNow - (6 - i)))} />}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        {show.members && <Card>
          <CardHeader title="Membership Overview" action={<span className="rounded-lg border border-line px-3 py-1 text-xs font-semibold text-muted">All time</span>} />
          <div className="flex flex-wrap items-center justify-center gap-5 p-4 pt-2">
            <Donut
              total={total}
              label="Members"
              data={[
                { name: "Active", value: counts.active, color: "#10b981" },
                { name: "Expired", value: counts.expired, color: "#f59e0b" },
                { name: "Pending", value: counts.pending, color: "#3b82f6" },
              ]}
            />
            <ul className="space-y-2 text-xs">
              {(
                [
                  ["Active", counts.active, "bg-emerald-500"],
                  ["Expired", counts.expired, "bg-amber-500"],
                  ["Pending", counts.pending, "bg-blue-500"],
                ] as const
              ).map(([l, v, c]) => (
                <li key={l} className="flex items-center gap-3">
                  <span className={`h-2.5 w-2.5 rounded-full ${c}`} />
                  <span className="w-14 text-ink">{l}</span>
                  <span className="font-bold">{v.toLocaleString("en-IN")}</span>
                  <span className="text-muted">({total ? Math.round((v / total) * 100) : 0}%)</span>
                </li>
              ))}
            </ul>
          </div>
        </Card>}
        <Card>
          <CardHeader title="Recent Activities" action={can("reports:view") && <Link href={`${base}/reports`} className="flex items-center gap-1 text-sm font-semibold text-brand-600">View All <ArrowRight className="h-4 w-4" /></Link>} />
          <ul className="space-y-4 p-4">
            {activities.length === 0 && <li className="text-sm text-muted">No activity yet.</li>}
            {activities.map((a) => {
              const meta = ACT[a.kind] ?? ACT.member;
              return (
                <li key={a.id} className="relative flex items-start gap-3 before:absolute before:left-[17px] before:top-10 before:h-[calc(100%-12px)] before:w-px before:bg-line last:before:hidden">
                  <IconTile icon={meta.icon} tone={meta.tone} soft size="sm" />
                  <div>
                    <p className="text-sm text-ink">{a.message}</p>
                    <p className="text-xs text-muted">{timeAgo(a.createdAt)}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
        {quick.length > 0 && <Card>
          <CardHeader title="Quick Actions" />
          <div className="grid grid-cols-2 gap-3 p-4">
            {quick.map((q) => (
              <Link key={q.label} href={q.href} className="group flex flex-col items-center justify-center gap-2 rounded-2xl border border-line/70 bg-gradient-to-b from-white to-slate-50 px-3 py-4 text-center text-sm font-semibold text-ink transition duration-200 hover:-translate-y-1 hover:border-brand-200 hover:shadow-lift">
                <span className="transition duration-200 group-hover:scale-110">
                  <IconTile icon={q.icon} tone={q.tone} />
                </span>
                {q.label}
              </Link>
            ))}
          </div>
          <p className="px-4 pb-4 text-xs text-muted">Financial year {fy.label} · as of {fmtDate(today)}</p>
        </Card>}
      </div>
    </div>
  );
}
