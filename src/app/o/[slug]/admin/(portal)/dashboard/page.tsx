import Link from "next/link";
import { ArrowRight, CalendarDays, CalendarPlus, FileText, IndianRupee, Megaphone, ReceiptText, UserPlus, Users, Wallet } from "lucide-react";
import { CommunityScene } from "@/components/auth-layout";
import { Donut } from "@/components/charts";
import { StatCard } from "@/components/stat-card";
import { Card, CardHeader, IconTile, type Tone } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { computeLedger } from "@/lib/domain";
import { addMonths, fmtDate, inr, monthStart, timeAgo, todayUTC } from "@/lib/format";
import { currentFeePlan, currentFy, fyOpening } from "@/lib/org";
import { fileUrl } from "@/lib/storage";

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

export default async function DashboardPage({ params }: PageProps<"/o/[slug]/admin/dashboard">) {
  const { slug } = await params;
  const { org, user } = await requireOrgAdmin(slug);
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
    db.eventRegistration.count({ where: { orgId: org.id, paymentStatus: { in: ["UNPAID", "PENDING_VERIFICATION"] }, event: { toDate: { gte: today } } } }),
  ]);
  const pendingFees = plan ? await db.memberFee.count({ where: { orgId: org.id, feePlanId: plan.id, status: "PENDING" } }) : 0;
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

  const quick = [
    { href: `${base}/members/new`, label: "Add Member", icon: UserPlus, tone: "sky" as Tone },
    { href: `${base}/notices/new`, label: "Create Notice", icon: Megaphone, tone: "violet" as Tone },
    { href: `${base}/events/new`, label: "Create Event", icon: CalendarPlus, tone: "green" as Tone },
    { href: `${base}/finance/income/new`, label: "Record Payment", icon: ReceiptText, tone: "amber" as Tone },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
            Welcome back, <span className="text-gradient-brand">{firstName}</span>
          </h1>
          <p className="mt-1 text-muted">Here&apos;s what&apos;s happening with your club today.</p>
        </div>
        <span className="flex items-center gap-2 rounded-xl border border-line bg-white/90 px-4 py-2 text-sm font-semibold shadow-sm backdrop-blur">
          <CalendarDays className="h-4 w-4 text-brand-600" />
          {new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date())}
        </span>
      </div>

      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-navy-950 via-navy-800 to-brand-600 text-white shadow-xl shadow-brand-900/20">
        <div className="bg-grid-white absolute inset-0 [mask-image:radial-gradient(ellipse_at_left,black,transparent_70%)]" />
        <span className="glow-orb -left-10 -top-16 h-56 w-56 bg-sky-400/30" />
        <span className="glow-orb right-1/4 -bottom-20 h-56 w-56 bg-violet-500/30" />
        {banner ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={banner} alt="" className="absolute inset-y-0 right-0 h-full w-2/3 object-cover opacity-90 [mask-image:linear-gradient(to_right,transparent,black_35%)]" />
        ) : (
          <CommunityScene className="absolute bottom-0 right-0 h-full w-2/3 text-sky-200/70" />
        )}
        <div className="relative flex min-h-48 flex-col justify-center gap-3 p-8">
          <span className="inline-flex w-fit items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold ring-1 ring-inset ring-white/20 backdrop-blur">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-300" /> {org.name}
          </span>
          <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Stronger Together</h2>
          <p className="max-w-md text-blue-100">{org.tagline || "A vibrant community, a brighter future"}</p>
          <div className="mt-1 flex flex-wrap gap-2 text-xs font-semibold">
            <span className="rounded-full bg-white/10 px-3 py-1 ring-1 ring-inset ring-white/15">{counts.active} active members</span>
            <span className="rounded-full bg-white/10 px-3 py-1 ring-1 ring-inset ring-white/15">{upcoming} upcoming events</span>
            <span className="rounded-full bg-white/10 px-3 py-1 ring-1 ring-inset ring-white/15">FY {fy.label}</span>
          </div>
          <div className="absolute bottom-6 right-6 flex gap-2">
            <Link href={`${base}/members/new`} className="hidden items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-sm font-semibold text-white ring-1 ring-inset ring-white/25 backdrop-blur transition hover:bg-white/25 sm:inline-flex">
              <UserPlus className="h-4 w-4" /> Add Member
            </Link>
            <Link href={`${base}/events`} className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-navy-900 shadow-lg transition hover:-translate-y-px hover:bg-blue-50">
              View Events <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={Users} tone="violet" label="Total Members" value={total.toLocaleString("en-IN")} trend={pct(newThisMonth, newLastMonth)} spark={memberSpark} />
        <StatCard icon={CalendarDays} tone="green" label="Upcoming Events" value={upcoming} trend={eventSpark[6] - eventSpark[5]} trendLabel={String(Math.abs(eventSpark[6] - eventSpark[5]))} spark={eventSpark} />
        <StatCard icon={Wallet} tone="amber" label="Total Balance" value={inr(ledger.totals.balance)} trend={pct(balanceSpark[6], balanceSpark[5])} spark={balanceSpark} />
        <StatCard icon={ReceiptText} tone="sky" label="Pending Payments" value={pendingNow} spark={months.map((_, i) => Math.max(0, pendingNow - (6 - i)))} />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card>
          <CardHeader title="Membership Overview" action={<span className="rounded-lg border border-line px-3 py-1 text-xs font-semibold text-muted">All time</span>} />
          <div className="flex flex-wrap items-center gap-6 p-5">
            <Donut
              total={total}
              label="Members"
              data={[
                { name: "Active", value: counts.active, color: "#10b981" },
                { name: "Expired", value: counts.expired, color: "#f59e0b" },
                { name: "Pending", value: counts.pending, color: "#3b82f6" },
              ]}
            />
            <ul className="space-y-4 text-sm">
              {(
                [
                  ["Active", counts.active, "bg-emerald-500"],
                  ["Expired", counts.expired, "bg-amber-500"],
                  ["Pending", counts.pending, "bg-blue-500"],
                ] as const
              ).map(([l, v, c]) => (
                <li key={l} className="flex items-center gap-3">
                  <span className={`h-3 w-3 rounded-full ${c}`} />
                  <span className="w-16 text-ink">{l}</span>
                  <span className="font-bold">{v.toLocaleString("en-IN")}</span>
                  <span className="text-muted">({total ? Math.round((v / total) * 100) : 0}%)</span>
                </li>
              ))}
            </ul>
          </div>
        </Card>
        <Card>
          <CardHeader title="Recent Activities" action={<Link href={`${base}/reports`} className="flex items-center gap-1 text-sm font-semibold text-brand-600">View All <ArrowRight className="h-4 w-4" /></Link>} />
          <ul className="space-y-4 p-5">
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
        <Card>
          <CardHeader title="Quick Actions" />
          <div className="grid grid-cols-2 gap-3 p-5">
            {quick.map((q) => (
              <Link key={q.label} href={q.href} className="group flex flex-col items-center justify-center gap-2 rounded-2xl border border-line/70 bg-gradient-to-b from-white to-slate-50 px-3 py-5 text-center text-sm font-semibold text-ink transition duration-200 hover:-translate-y-1 hover:border-brand-200 hover:shadow-lift">
                <span className="transition duration-200 group-hover:scale-110">
                  <IconTile icon={q.icon} tone={q.tone} />
                </span>
                {q.label}
              </Link>
            ))}
          </div>
          <p className="px-5 pb-4 text-xs text-muted">Financial year {fy.label} · as of {fmtDate(today)}</p>
        </Card>
      </div>
    </div>
  );
}
