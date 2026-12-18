import { BadgeCheck, CalendarCheck, Clock, Tag } from "lucide-react";
import { Pagination, paginate } from "@/components/list-tools";
import { MobileTitle } from "@/components/mobile-shell";
import { Notice, StatusPill } from "@/components/ui";
import { requireMember } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { fmtDate, inr, todayUTC } from "@/lib/format";
import { currentFeePlan } from "@/lib/org";

export const metadata = { title: "Membership" };

export default async function Membership({ params, searchParams }: PageProps<"/o/[slug]/app/membership">) {
  const { slug } = await params;
  const q = await searchParams;
  const { org, member } = await requireMember(slug);
  const [category, plan, fees] = await Promise.all([
    member.categoryId ? db.memberCategory.findUnique({ where: { id: member.categoryId } }) : null,
    currentFeePlan(org.id),
    db.memberFee.findMany({ where: { memberId: member.id, orgId: org.id }, include: { feePlan: true }, orderBy: { feePlan: { periodStart: "desc" } } }),
  ]);
  const cur = plan ? fees.find((f) => f.feePlanId === plan.id) : undefined;
  const expired = member.validTill && member.validTill < todayUTC();
  const items = [
    { icon: BadgeCheck, label: "Status", value: <StatusPill status={expired ? "EXPIRED" : member.status} /> },
    { icon: Tag, label: "Category", value: category?.name ?? "–" },
    { icon: CalendarCheck, label: "Member Since", value: fmtDate(member.joinedAt) },
    { icon: Clock, label: "Valid Till", value: fmtDate(member.validTill) || "–" },
  ];
  const pgFees = paginate(fees, q, 6);
  return (
    <>
      <MobileTitle title="Membership" back={`/o/${slug}/app`} />
      <div className="grid grid-cols-2 gap-3">
        {items.map((i) => (
          <div key={i.label} className="rounded-2xl bg-white p-3 shadow-card ring-1 ring-line/50">
            <i.icon className="h-5 w-5 text-brand-600" />
            <div className="mt-2 text-xs text-muted">{i.label}</div>
            <div className="mt-0.5 text-sm font-bold text-navy-900">{i.value}</div>
          </div>
        ))}
      </div>
      {plan && (
        <div className="mt-4 rounded-3xl bg-white p-4 shadow-card ring-1 ring-line/50">
          <h3 className="font-bold text-navy-900">{plan.name}</h3>
          <p className="text-xs text-muted">
            {fmtDate(plan.periodStart)} – {fmtDate(plan.periodEnd)}
          </p>
          <div className="mt-3 flex items-center justify-between">
            <span className="text-2xl font-extrabold text-brand-700">{inr(cur?.amount ?? plan.amount)}</span>
            {cur ? <StatusPill status={cur.status} /> : <StatusPill status="NOT_BILLABLE" label="Not assigned" />}
          </div>
          {cur?.status === "UNPAID" && (
            <div className="mt-3">
              <Notice tone="amber">Your membership fee is not paid yet. Please pay the treasurer{org.upiId ? ` or via UPI to ${org.upiId}` : ""}.</Notice>
            </div>
          )}
        </div>
      )}
      <h3 className="mb-2 mt-5 text-sm font-bold text-navy-900">Fee History</h3>
      <div className="space-y-2">
        {fees.length === 0 && <p className="rounded-2xl bg-white p-3 text-sm text-muted">No fee records.</p>}
        {pgFees.items.map((f) => (
          <div key={f.id} className="flex items-center justify-between rounded-2xl bg-white p-3 shadow-card ring-1 ring-line/50">
            <div>
              <div className="text-sm font-semibold">{f.feePlan.name}</div>
              <div className="text-xs text-muted">{f.paidOn ? `Paid ${fmtDate(f.paidOn)}` : "Not paid"}</div>
            </div>
            <div className="text-right">
              <div className="text-sm font-bold">{inr(f.amount)}</div>
              <StatusPill status={f.status} />
            </div>
          </div>
        ))}
      </div>
      <Pagination compact base={`/o/${slug}/app/membership`} params={q} total={pgFees.total} page={pgFees.page} size={pgFees.size} noun="fee records" />
    </>
  );
}
