import { CalendarDays, HandCoins, Receipt } from "lucide-react";
import { MobileTitle } from "@/components/mobile-shell";
import { Tabs, sp, Pagination, paginate } from "@/components/list-tools";
import { StatusPill } from "@/components/ui";
import { requireMember } from "@/lib/auth/session";
import { payModeLabel } from "@/lib/constants";
import { db } from "@/lib/db";
import { fmtDate, inr, toNum } from "@/lib/format";

export const metadata = { title: "My Payments" };

type Row = { key: string; kind: "Membership" | "Event" | "Contribution"; title: string; date: Date | null; amount: number; status: string; mode?: string | null; ref?: string | null };

export default async function MyPayments({ params, searchParams }: PageProps<"/o/[slug]/app/payments">) {
  const { slug } = await params;
  const q = await searchParams;
  const { org, member } = await requireMember(slug);
  const base = `/o/${slug}/app/payments`;
  const tab = sp(q, "tab") ?? "all";
  const [fees, regs, contribs] = await Promise.all([
    db.memberFee.findMany({ where: { memberId: member.id, orgId: org.id }, include: { feePlan: true } }),
    db.eventRegistration.findMany({ where: { memberId: member.id, orgId: org.id }, include: { event: true } }),
    db.contribution.findMany({ where: { memberId: member.id, orgId: org.id } }),
  ]);
  const rows: Row[] = [
    ...fees.map((f) => ({ key: `f${f.id}`, kind: "Membership" as const, title: f.feePlan.name, date: f.paidOn ?? f.feePlan.periodStart, amount: toNum(f.amount), status: f.status, mode: f.mode, ref: f.reference })),
    ...regs
      .filter((r) => toNum(r.event.amount) > 0)
      .map((r) => ({ key: `e${r.id}`, kind: "Event" as const, title: r.event.name, date: r.paidAt ?? r.registeredAt, amount: toNum(r.event.amount), status: r.paymentStatus, mode: r.mode, ref: r.referenceNo })),
    ...contribs.map((c) => ({ key: `c${c.id}`, kind: "Contribution" as const, title: c.title, date: c.date, amount: toNum(c.amount), status: c.status, mode: c.mode, ref: c.reference })),
  ].sort((a, b) => (b.date?.getTime() ?? 0) - (a.date?.getTime() ?? 0));
  const list = tab === "all" ? rows : rows.filter((r) => r.kind.toLowerCase() === tab);
  const paid = rows.filter((r) => r.status === "PAID").reduce((a, r) => a + r.amount, 0);
  const due = rows.filter((r) => r.status === "PENDING" || r.status === "UNPAID").reduce((a, r) => a + r.amount, 0);
  const icon = { Membership: Receipt, Event: CalendarDays, Contribution: HandCoins };

  const pgList = paginate(list, q, 8);
  return (
    <>
      <MobileTitle title="My Payments" subtitle="Receipts for fees, events and contributions" back={`/o/${slug}/app`}>
        <div className="mb-2.5 grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-white/12 px-3 py-2 ring-1 ring-inset ring-white/20">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-emerald-200">Total Paid</div>
            <div className="text-base font-extrabold">{inr(paid)}</div>
          </div>
          <div className="rounded-xl bg-white/12 px-3 py-2 ring-1 ring-inset ring-white/20">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-amber-200">Pending</div>
            <div className="text-base font-extrabold">{inr(due)}</div>
          </div>
        </div>
        <Tabs
          items={[
            { href: base, label: "All", active: tab === "all" },
            { href: `${base}?tab=membership`, label: "Membership", active: tab === "membership" },
            { href: `${base}?tab=event`, label: "Event", active: tab === "event" },
            { href: `${base}?tab=contribution`, label: "Contribution", active: tab === "contribution" },
          ]}
        />
      </MobileTitle>
      <div className="space-y-2">
        {list.length === 0 && <p className="rounded-2xl bg-white p-5 text-center text-sm text-muted">No payments yet.</p>}
        {pgList.items.map((r) => {
          const Icon = icon[r.kind];
          return (
            <div key={r.key} className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-card ring-1 ring-line/50">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                <Icon className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="line-clamp-2 [overflow-wrap:anywhere] text-sm font-semibold leading-snug text-navy-900">{r.title}</div>
                <div className="truncate text-xs text-muted">
                  {r.kind} · {fmtDate(r.date)}
                  {r.mode && ` · ${payModeLabel(r.mode)}`}
                  {r.ref && ` · ${r.ref}`}
                </div>
              </div>
              <div className="text-right">
                <div className="text-sm font-bold text-navy-900">{inr(r.amount)}</div>
                <StatusPill status={r.status} label={r.status === "PENDING_VERIFICATION" ? "Verifying" : r.status === "UNPAID" ? "Due" : undefined} />
              </div>
            </div>
          );
        })}
      </div>
      <Pagination compact base={`/o/${slug}/app/payments`} params={q} total={pgList.total} page={pgList.page} size={pgList.size} noun="payments" />
    </>
  );
}
