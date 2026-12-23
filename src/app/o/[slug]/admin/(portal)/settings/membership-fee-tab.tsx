// Settings › Membership Fee: the amount every member pays for the year. The member form shows it read-only.
import { IndianRupee, Pencil, Plus, UserPlus } from "lucide-react";
import { Modal } from "@/components/client-bits";
import { InlineAction } from "@/components/form";
import { Card, CardHeader, Notice, Pill, Table, Td, Th, buttonClass } from "@/components/ui";
import { db } from "@/lib/db";
import { fyRange } from "@/lib/domain";
import { feePlanForToday } from "@/lib/fees";
import { addMonths, dateInput, fmtDate, inr, toNum, todayUTC } from "@/lib/format";
import { assignFeePlan, saveFeePlan } from "@/server/fees";
import { FeeAmountForm, PlanForm } from "../members/fee-forms";

export async function MembershipFeeTab({ slug, org, perm }: { slug: string; org: { id: number; fyStartMonth: number }; perm: { create: boolean; edit: boolean } }) {
  const [plans, plan, groups] = await Promise.all([
    db.feePlan.findMany({ where: { orgId: org.id }, orderBy: { periodStart: "desc" } }),
    feePlanForToday(org.id),
    db.memberFee.groupBy({ by: ["feePlanId", "status"], where: { orgId: org.id }, _count: true }),
  ]);
  // active members with no fee for this year (a deactivated one counts as recorded: it comes back by Reactivate)
  const missing = plan ? await db.member.count({ where: { orgId: org.id, status: "ACTIVE", fees: { none: { feePlanId: plan.id } } } }) : 0;
  const count = (id: number, s: "PAID" | "UNPAID") => groups.find((g) => g.feePlanId === id && g.status === s)?._count ?? 0;
  const year = (d: Date) => {
    const fy = fyRange(d, org.fyStartMonth);
    const [from, to] = [fy.start.getUTCFullYear(), fy.end.getUTCFullYear()];
    return { name: `Annual Membership ${from === to ? from : `${from}-${String(to).slice(2)}`}`, periodStart: dateInput(fy.start), periodEnd: dateInput(fy.end) };
  };
  const now = plan ? { name: plan.name, periodStart: dateInput(plan.periodStart), periodEnd: dateInput(plan.periodEnd) } : year(todayUTC());
  const after = plan ? new Date(plan.periodEnd.getTime() + 86400000) : addMonths(fyRange(todayUTC(), org.fyStartMonth).start, 12);
  const next = year(after);
  const nextTaken = plans.some((p) => p.periodStart <= new Date(next.periodEnd) && p.periodEnd >= new Date(next.periodStart));
  const canSave = plan ? perm.edit : perm.create;
  const unpaid = plan ? count(plan.id, "UNPAID") : 0;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title="Membership Fee" />
        <div className="space-y-4 p-4">
          {!plan && <Notice tone="amber">The membership fee for this year is not set yet. Until you set it, new members are added without a fee.</Notice>}
          <FeeAmountForm
            key={`${plan?.id}-${plan?.amount}`}
            action={saveFeePlan.bind(null, slug, plan?.id ?? null)}
            year={now}
            period={`${fmtDate(new Date(now.periodStart))} – ${fmtDate(new Date(now.periodEnd))}`}
            amount={plan ? String(toNum(plan.amount)) : ""}
            canSave={canSave}
          />
          <Notice>
            This amount appears read-only when you add or edit a member. Changing it also updates the {unpaid > 0 ? <b>{unpaid} unpaid</b> : "unpaid"} fee{unpaid === 1 ? "" : "s"} for this year. Fees already paid keep the amount that was paid.
          </Notice>
          {plan && missing > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line p-3">
              <p className="min-w-0 flex-1 basis-60 text-sm">
                <b>{missing}</b> active member{missing === 1 ? " has" : "s have"} no fee recorded for this year.
              </p>
              {perm.create && (
                <InlineAction action={assignFeePlan.bind(null, slug)} hidden={{ planId: plan.id }} confirm={`Add ${plan.name} (${inr(plan.amount)}) as not paid to ${missing} active member(s)? They are told about it in the app.`} btn={buttonClass("primary")}>
                  <UserPlus className="h-4 w-4" /> Add as unpaid
                </InlineAction>
              )}
            </div>
          )}
        </div>
      </Card>
      {plans.length > 0 && (
        <Card>
          <CardHeader
            title="Fee by Year"
            action={
              perm.create && plan && !nextTaken && (
                <Modal title="Set Next Year's Fee" variant="outline" trigger={<><Plus className="h-4 w-4" /> Set Next Year</>}>
                  <PlanForm action={saveFeePlan.bind(null, slug, null)} values={{ ...next, amount: String(toNum(plan.amount)) }} />
                </Modal>
              )
            }
          />
          <div className="p-4">
            <Table>
              <thead>
                <tr>
                  <Th>Year</Th>
                  <Th>Period</Th>
                  <Th className="text-right">Amount</Th>
                  <Th className="text-right">Paid</Th>
                  <Th className="text-right">Not Paid</Th>
                  {perm.edit && <Th className="text-right">Actions</Th>}
                </tr>
              </thead>
              <tbody>
                {plans.map((p) => (
                  <tr key={p.id}>
                    <Td className="font-semibold">
                      <span className="flex flex-wrap items-center gap-2">
                        <IndianRupee className="h-4 w-4 text-brand-600" /> {p.name} {p.id === plan?.id && <Pill tone="blue">Current</Pill>}
                      </span>
                    </Td>
                    <Td className="whitespace-nowrap text-muted">
                      {fmtDate(p.periodStart)} – {fmtDate(p.periodEnd)}
                    </Td>
                    <Td className="text-right font-semibold">{inr(p.amount)}</Td>
                    <Td className="text-right">{count(p.id, "PAID")}</Td>
                    <Td className="text-right">{count(p.id, "UNPAID")}</Td>
                    {perm.edit && (
                      <Td>
                        <div className="flex justify-end">
                          <Modal title={`Edit ${p.name}`} triggerClass="rounded-lg p-2 text-brand-600 hover:bg-brand-50" trigger={<Pencil className="h-4 w-4" aria-label={`Edit ${p.name}`} />}>
                            <PlanForm action={saveFeePlan.bind(null, slug, p.id)} values={{ name: p.name, periodStart: dateInput(p.periodStart), periodEnd: dateInput(p.periodEnd), amount: String(toNum(p.amount)) }} />
                          </Modal>
                        </div>
                      </Td>
                    )}
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
        </Card>
      )}
    </div>
  );
}
