import Link from "next/link";
import { CheckCircle2, Clock, HandCoins, IndianRupee, Pencil, Plus, Trash2, Undo2, UserPlus, Wallet } from "lucide-react";
import { Modal } from "@/components/client-bits";
import { InlineAction } from "@/components/form";
import { FilterBar, FilterSelect, Pagination, Tabs, pageOf, sp } from "@/components/list-tools";
import { Avatar, Card, EmptyState, MiniStat, PageHeader, Pill, StatusPill, Table, Td, Th, buttonClass } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { payModeLabel } from "@/lib/constants";
import { db } from "@/lib/db";
import { dateInput, fmtDate, inr, num, toNum, todayUTC } from "@/lib/format";
import { currentFeePlan } from "@/lib/org";
import { fileUrl } from "@/lib/storage";
import { assignFeePlan, deleteContribution, markContributionPaid, recordFeePayment, removeMemberFee, saveContribution, saveFeePlan, undoFeePayment } from "@/server/fees";
import type { Prisma } from "@/generated/prisma/client";
import { ContributionForm, PayForm, PlanForm } from "./fee-forms";

export const metadata = { title: "Membership Fees" };

export default async function FeesPage({ params, searchParams }: PageProps<"/o/[slug]/admin/membership-fees">) {
  const { slug } = await params;
  const q = await searchParams;
  const { org, can } = await requireOrgAdmin(slug);
  const base = `/o/${slug}/admin/membership-fees`;
  const tab = sp(q, "tab") === "contributions" ? "contributions" : "fees";
  const write = can("fees:write");
  const today = dateInput(todayUTC());

  const plans = await db.feePlan.findMany({ where: { orgId: org.id }, orderBy: { periodStart: "desc" } });
  const current = await currentFeePlan(org.id);
  const plan = plans.find((p) => p.id === Number(sp(q, "plan"))) ?? current;

  return (
    <>
      <PageHeader
        title="Membership Fees"
        subtitle="Fee plans, member dues and contributions."
        actions={
          write && (
            <Modal title="New Fee Plan" trigger={<><Plus className="h-4 w-4" /> New Fee Plan</>}>
              <PlanForm action={saveFeePlan.bind(null, slug, null)} />
            </Modal>
          )
        }
      />
      <div className="mb-5">
        <Tabs
          items={[
            { href: base, label: "Membership Fees", active: tab === "fees" },
            { href: `${base}?tab=contributions`, label: "Contributions", active: tab === "contributions" },
          ]}
        />
      </div>
      {tab === "fees" ? (
        <FeesTab slug={slug} orgId={org.id} base={base} q={q} plan={plan ?? null} plans={plans} write={write} today={today} />
      ) : (
        <ContributionsTab slug={slug} orgId={org.id} base={base} q={q} write={write} today={today} />
      )}
    </>
  );
}

type PlanRow = { id: number; name: string; periodStart: Date; periodEnd: Date; amount: Prisma.Decimal };

async function FeesTab({ slug, orgId, base, q, plan, plans, write, today }: { slug: string; orgId: number; base: string; q: Record<string, string | string[] | undefined>; plan: PlanRow | null; plans: PlanRow[]; write: boolean; today: string }) {
  if (!plan)
    return (
      <Card>
        <EmptyState icon={Wallet} title="No fee plans yet" text="Create a fee plan (e.g. Annual Membership) and assign it to active members." />
      </Card>
    );
  const status = sp(q, "status");
  const search = sp(q, "q") ?? "";
  const where: Prisma.MemberFeeWhereInput = {
    orgId,
    feePlanId: plan.id,
    status: status ? (status as "PAID") : undefined,
    ...(search ? { member: { OR: [{ name: { contains: search } }, { membershipCode: { contains: search } }, { mobile: { contains: search } }] } } : {}),
  };
  const { page, size, skip, take } = pageOf(q, 10);
  const [total, rows, agg, unassigned] = await Promise.all([
    db.memberFee.count({ where }),
    db.memberFee.findMany({ where, include: { member: true }, orderBy: [{ status: "asc" }, { member: { membershipCode: "asc" } }], skip, take }),
    db.memberFee.groupBy({ by: ["status"], where: { orgId, feePlanId: plan.id }, _sum: { amount: true }, _count: true }),
    db.member.count({ where: { orgId, status: "ACTIVE", fees: { none: { feePlanId: plan.id } } } }),
  ]);
  const g = (s: "PAID" | "PENDING") => agg.find((a) => a.status === s);
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MiniStat icon={IndianRupee} tone="blue" label="Plan Amount" value={inr(plan.amount)} sub={`${fmtDate(plan.periodStart)} – ${fmtDate(plan.periodEnd)}`} />
        <MiniStat icon={CheckCircle2} tone="green" label="Collected" value={inr(toNum(g("PAID")?._sum.amount))} sub={`${g("PAID")?._count ?? 0} members paid`} />
        <MiniStat icon={Clock} tone="amber" label="Pending" value={inr(toNum(g("PENDING")?._sum.amount))} sub={`${g("PENDING")?._count ?? 0} members pending`} />
        <MiniStat icon={UserPlus} tone="violet" label="Not Assigned" value={unassigned} sub="Active members without this plan" />
      </div>
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5">
          <div className="flex flex-wrap items-center gap-2">
            {plans.map((p) => (
              <Link key={p.id} href={`${base}?plan=${p.id}`} className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 ${p.id === plan.id ? "bg-brand-600 text-white ring-brand-600" : "bg-white text-muted ring-line hover:text-ink"}`}>
                {p.name}
              </Link>
            ))}
          </div>
          {write && (
            <div className="flex gap-2">
              <Modal title="Edit Fee Plan" variant="outline" trigger={<><Pencil className="h-4 w-4" /> Edit Plan</>}>
                <PlanForm action={saveFeePlan.bind(null, slug, plan.id)} values={{ name: plan.name, periodStart: dateInput(plan.periodStart), periodEnd: dateInput(plan.periodEnd), amount: String(toNum(plan.amount)) }} />
              </Modal>
              {unassigned > 0 && (
                <InlineAction action={assignFeePlan.bind(null, slug)} hidden={{ planId: plan.id }} confirm={`Assign "${plan.name}" to ${unassigned} active member(s)?`} btn={buttonClass("primary")}>
                  <UserPlus className="h-4 w-4" /> Assign to {unassigned} member(s)
                </InlineAction>
              )}
            </div>
          )}
        </div>
        <FilterBar base={base} q={search} qPlaceholder="Search member name, ID, mobile…">
          <input type="hidden" name="plan" value={plan.id} />
          <FilterSelect name="status" label="Status" value={status} options={[{ value: "", label: "All" }, { value: "PAID", label: "Paid" }, { value: "PENDING", label: "Pending" }]} />
        </FilterBar>
        <div className="p-5">
          {rows.length === 0 ? (
            <EmptyState icon={Wallet} title="No dues found" text={unassigned ? "Assign the plan to members to start tracking dues." : "Try a different filter."} />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Member</Th>
                  <Th>Mobile</Th>
                  <Th className="text-right">Amount (₹)</Th>
                  <Th>Status</Th>
                  <Th>Paid On</Th>
                  <Th>Mode / Ref</Th>
                  <Th className="text-right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((f) => (
                  <tr key={f.id} className="hover:bg-slate-50/60">
                    <Td>
                      <Link href={`/o/${slug}/admin/members/${f.member.id}`} className="flex items-center gap-3">
                        <Avatar src={fileUrl(f.member.photoFileId)} name={f.member.name} />
                        <div>
                          <div className="font-semibold">{f.member.name}</div>
                          <div className="text-xs text-muted">{f.member.membershipCode}</div>
                        </div>
                      </Link>
                    </Td>
                    <Td>{f.member.mobile}</Td>
                    <Td className="text-right font-semibold">{num(f.amount)}</Td>
                    <Td>
                      <StatusPill status={f.status} />
                    </Td>
                    <Td>{fmtDate(f.paidOn)}</Td>
                    <Td className="text-muted">{f.mode ? `${payModeLabel(f.mode)}${f.reference ? ` · ${f.reference}` : ""}` : "–"}</Td>
                    <Td>
                      {write && (
                        <div className="flex justify-end gap-1">
                          {f.status === "PENDING" ? (
                            <>
                              <Modal title={`Record Payment · ${f.member.name}`} size="sm" trigger={<><HandCoins className="h-4 w-4" /> Record</>}>
                                <PayForm action={recordFeePayment.bind(null, slug, f.id)} today={today} amount={inr(f.amount)} />
                              </Modal>
                              <InlineAction action={removeMemberFee.bind(null, slug)} hidden={{ id: f.id }} confirm={`Remove this due for ${f.member.name}?`} btn="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50">
                                <Trash2 className="h-4 w-4" />
                              </InlineAction>
                            </>
                          ) : (
                            <InlineAction action={undoFeePayment.bind(null, slug)} hidden={{ id: f.id }} confirm="Undo this payment? The linked ledger income entry will be removed." btn={buttonClass("ghost", "sm")}>
                              <Undo2 className="h-4 w-4" /> Undo
                            </InlineAction>
                          )}
                        </div>
                      )}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </div>
        <Pagination base={base} params={q} total={total} page={page} size={size} noun="members" />
      </Card>
    </div>
  );
}

async function ContributionsTab({ slug, orgId, base, q, write, today }: { slug: string; orgId: number; base: string; q: Record<string, string | string[] | undefined>; write: boolean; today: string }) {
  const status = sp(q, "status");
  const search = sp(q, "q") ?? "";
  const where: Prisma.ContributionWhereInput = {
    orgId,
    status: status ? (status as "PAID") : undefined,
    ...(search ? { OR: [{ title: { contains: search } }, { member: { name: { contains: search } } }, { member: { membershipCode: { contains: search } } }] } : {}),
  };
  const { page, size, skip, take } = pageOf(q, 10);
  const [total, rows, agg, members] = await Promise.all([
    db.contribution.count({ where }),
    db.contribution.findMany({ where, include: { member: true }, orderBy: [{ date: "desc" }, { id: "desc" }], skip, take }),
    db.contribution.groupBy({ by: ["status"], where: { orgId }, _sum: { amount: true }, _count: true }),
    write ? db.member.findMany({ where: { orgId, status: "ACTIVE" }, orderBy: { name: "asc" }, select: { id: true, name: true, membershipCode: true } }) : [],
  ]);
  const g = (s: "PAID" | "PENDING") => agg.find((a) => a.status === s);
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <MiniStat icon={CheckCircle2} tone="green" label="Received" value={inr(toNum(g("PAID")?._sum.amount))} sub={`${g("PAID")?._count ?? 0} contributions`} />
        <MiniStat icon={Clock} tone="amber" label="Pledged / Pending" value={inr(toNum(g("PENDING")?._sum.amount))} sub={`${g("PENDING")?._count ?? 0} contributions`} />
        <MiniStat icon={HandCoins} tone="violet" label="Total" value={inr(toNum(g("PAID")?._sum.amount) + toNum(g("PENDING")?._sum.amount))} />
      </div>
      <Card>
        <FilterBar
          base={base}
          q={search}
          qPlaceholder="Search title or member…"
          extra={
            write && (
              <div className="ml-auto">
                <Modal title="Add Contribution" wide trigger={<><Plus className="h-4 w-4" /> Add Contribution</>}>
                  <ContributionForm action={saveContribution.bind(null, slug)} members={members.map((m) => ({ id: m.id, label: `${m.name} (${m.membershipCode})` }))} today={today} />
                </Modal>
              </div>
            )
          }
        >
          <input type="hidden" name="tab" value="contributions" />
          <FilterSelect name="status" label="Status" value={status} options={[{ value: "", label: "All" }, { value: "PAID", label: "Paid" }, { value: "PENDING", label: "Pending" }]} />
        </FilterBar>
        <div className="p-5">
          {rows.length === 0 ? (
            <EmptyState icon={HandCoins} title="No contributions" text="Record voluntary contributions and donations from members." />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Date</Th>
                  <Th>Member</Th>
                  <Th>Title</Th>
                  <Th className="text-right">Amount (₹)</Th>
                  <Th>Status</Th>
                  <Th>Mode</Th>
                  <Th className="text-right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/60">
                    <Td className="whitespace-nowrap">{fmtDate(c.date)}</Td>
                    <Td>
                      <div className="font-semibold">{c.member.name}</div>
                      <div className="text-xs text-muted">{c.member.membershipCode}</div>
                    </Td>
                    <Td>
                      <div className="font-medium">{c.title}</div>
                      {c.purpose && <div className="text-xs text-muted">{c.purpose}</div>}
                    </Td>
                    <Td className="text-right font-semibold">{num(c.amount)}</Td>
                    <Td>
                      <StatusPill status={c.status} />
                    </Td>
                    <Td>{c.mode ? <Pill tone={c.mode === "CASH" ? "amber" : "blue"}>{payModeLabel(c.mode)}</Pill> : "–"}</Td>
                    <Td>
                      {write && (
                        <div className="flex justify-end gap-1">
                          {c.status === "PENDING" && (
                            <Modal title={`Mark Paid · ${c.member.name}`} size="sm" trigger={<><HandCoins className="h-4 w-4" /> Mark Paid</>}>
                              <PayForm action={markContributionPaid.bind(null, slug, c.id)} today={today} amount={inr(c.amount)} />
                            </Modal>
                          )}
                          <InlineAction action={deleteContribution.bind(null, slug)} hidden={{ id: c.id }} confirm="Delete this contribution? Any linked ledger entry will be removed." btn="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50">
                            <Trash2 className="h-4 w-4" />
                          </InlineAction>
                        </div>
                      )}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </div>
        <Pagination base={base} params={q} total={total} page={page} size={size} noun="contributions" />
      </Card>
    </div>
  );
}
