import Link from "next/link";
import { CalendarCheck, CheckCircle2, Clock, Eye, HandCoins, Pencil, Phone, Plus, Power, UserPlus, Users } from "lucide-react";
import { redirect } from "next/navigation";
import { Modal } from "@/components/client-bits";
import { InlineAction } from "@/components/form";
import { FilterBar, FilterSelect, Pagination, Tabs, pageOf, sp } from "@/components/list-tools";
import { Avatar, Card, EmptyState, LinkButton, MiniStat, PageHeader, StatusPill, Table, Td, Th } from "@/components/ui";
import { PdfOrientationMenu } from "@/components/pdf-orientation";
import { requireOrgAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { modeChoices } from "@/lib/pay-modes";
import { ACTIVE } from "@/lib/deactivate";
import { dateInput, fmtDate, inr, monthStart, toNum, todayUTC } from "@/lib/format";
import { currentFeePlan } from "@/lib/org";
import { fileUrl } from "@/lib/storage";
import { recordFeePayment } from "@/server/fees";
import { setMemberStatus } from "@/server/members";
import { ContributionsTab } from "./contributions-tab";
import { CopyInviteButton } from "./copy-invite";
import { PayForm } from "./fee-forms";
import type { Prisma } from "@/generated/prisma/client";

export const metadata = { title: "Members" };

export default async function MembersPage({ params, searchParams }: PageProps<"/o/[slug]/admin/members">) {
  const { slug } = await params;
  const q = await searchParams;
  // the page serves two permissions: member records ("members") and their fees and contributions ("fees")
  const { org, can } = await requireOrgAdmin(slug);
  const see = { members: can("members:view"), fees: can("fees:view") };
  if (!see.members && !see.fees) redirect(`/o/${slug}/admin/dashboard?denied=members`);
  const base = `/o/${slug}/admin/members`;
  const today = dateInput(todayUTC());
  const tab = see.fees && sp(q, "tab") === "contributions" ? "contributions" : "members";
  const header = (
    <PageHeader
      title="Member Management"
      subtitle={see.fees ? "Member records, membership fees and contributions." : "Add, manage and maintain organization member records."}
      actions={
        can("members:create") && (
          <LinkButton href={`${base}/new`}>
            <Plus className="h-4 w-4" /> Add Member
          </LinkButton>
        )
      }
    >
      {see.fees && (
        <Tabs
          items={[
            { href: base, label: "Members", active: tab === "members" },
            { href: `${base}?tab=contributions`, label: "Contributions", active: tab === "contributions" },
          ]}
        />
      )}
    </PageHeader>
  );
  if (tab === "contributions")
    return (
      <>
        {header}
        <ContributionsTab slug={slug} orgId={org.id} base={base} q={q} perm={{ create: can("fees:create"), edit: can("fees:edit"), del: can("fees:delete") }} today={today} />
      </>
    );
  const search = sp(q, "q") ?? "";
  const status = sp(q, "status") ?? "";
  const category = Number(sp(q, "category")) || undefined;
  const fee = sp(q, "fee") ?? "";
  const [plans, current] = await Promise.all([db.feePlan.findMany({ where: { orgId: org.id }, orderBy: { periodStart: "desc" } }), currentFeePlan(org.id)]);
  // this year's fee, or an earlier year chosen in the filter
  const plan = plans.find((p) => p.id === Number(sp(q, "plan"))) ?? current;

  const where: Prisma.MemberWhereInput = {
    orgId: org.id,
    status: status ? (status as "ACTIVE") : undefined,
    categoryId: category,
    ...(search ? { OR: [{ name: { contains: search } }, { membershipCode: { contains: search } }, { mobile: { contains: search.replace(/\s+/g, "") } }] } : {}),
    ...(plan && ["PAID", "UNPAID", "NONE"].includes(fee) ? { fees: fee === "NONE" ? { none: { feePlanId: plan.id } } : { some: { feePlanId: plan.id, status: fee as "PAID" } } } : {}),
  };
  const { page, size, skip, take } = pageOf(q, 10);
  const [total, members, categories, allCount, feeSums, newCount] = await Promise.all([
    db.member.count({ where }),
    db.member.findMany({ where, orderBy: { membershipCode: "asc" }, skip, take, include: { category: true, fees: plan ? { where: { feePlanId: plan.id, ...ACTIVE } } : false } }),
    db.memberCategory.findMany({ where: { orgId: org.id }, orderBy: { name: "asc" } }),
    db.member.count({ where: { orgId: org.id } }),
    plan ? db.memberFee.groupBy({ by: ["status"], where: { orgId: org.id, feePlanId: plan.id }, _sum: { amount: true }, _count: true }) : [],
    db.member.count({ where: { orgId: org.id, joinedAt: { gte: monthStart(todayUTC()) } } }),
  ]);
  const modes = await modeChoices(org.id);
  const fees = (s: "PAID" | "UNPAID") => {
    const g = feeSums.find((x) => x.status === s);
    return { count: g?._count ?? 0, amount: inr(toNum(g?._sum.amount)) };
  };
  const exportQs = new URLSearchParams(Object.entries({ q: search, status, category: category ? String(category) : "", fee, plan: fee && plan && plan.id !== current?.id ? String(plan.id) : "" }).filter(([, v]) => v)).toString();

  return (
    <>
      {header}
      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MiniStat icon={Users} tone="blue" label="Total Members" value={allCount} />
        <MiniStat icon={CheckCircle2} tone="green" label="Fees Paid" value={fees("PAID").count} sub={plan ? `${fees("PAID").amount} · ${plan.name}` : "No fee set"} />
        <MiniStat icon={Clock} tone="rose" label="Fees Not Paid" value={fees("UNPAID").count} sub={plan ? `${fees("UNPAID").amount} · ${plan.name}` : "No fee set"} />
        <MiniStat icon={UserPlus} tone="violet" label="New Members" value={newCount} sub="This month" />
      </div>
      <Card>
        <FilterBar
          base={base}
          q={search}
          qPlaceholder="Search by Member ID, Name or Mobile"
          extra={
            (see.members || can("reports:view")) && <PdfOrientationMenu href={`/api/members-pdf?org=${slug}${exportQs ? `&${exportQs}` : ""}`} />
          }
        >
          <FilterSelect
            name="status"
            label="Status"
            value={status}
            options={[
              { value: "", label: "All Members" },
              { value: "ACTIVE", label: "Active" },
              { value: "PENDING", label: "Pending" },
              { value: "EXPIRED", label: "Expired" },
              { value: "INACTIVE", label: "Inactive" },
            ]}
          />
          <FilterSelect name="category" label="Category" value={category ? String(category) : ""} options={[{ value: "", label: "All Categories" }, ...categories.map((c) => ({ value: String(c.id), label: c.name }))]} />
          {plans.length > 1 && plan && <FilterSelect name="plan" label="Fee Year" value={String(plan.id)} options={plans.map((p) => ({ value: String(p.id), label: p.name }))} />}
          {plan && (
            <FilterSelect
              name="fee"
              label="Fee Status"
              value={fee}
              options={[
                { value: "", label: "Any" },
                { value: "PAID", label: "Paid" },
                { value: "UNPAID", label: "Not Paid" },
                { value: "NONE", label: "Not recorded" },
              ]}
            />
          )}
        </FilterBar>
        <div className="p-4">
          {members.length === 0 ? (
            <EmptyState icon={Users} title="No members found" text={search ? "Try another search." : "Add your first member to get started."} />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>#</Th>
                  <Th>Photo</Th>
                  <Th>Member ID</Th>
                  <Th>Member Name</Th>
                  <Th>Mobile Number</Th>
                  <Th>Category</Th>
                  <Th>Fee Status</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {members.map((m, i) => {
                  const f = Array.isArray(m.fees) ? m.fees[0] : undefined;
                  return (
                    <tr key={m.id} className="hover:bg-slate-50/60">
                      <Td>{skip + i + 1}</Td>
                      <Td>
                        <Avatar src={fileUrl(m.photoFileId)} name={m.name} />
                      </Td>
                      <Td className="font-medium">{m.membershipCode}</Td>
                      <Td>
                        {see.members ? (
                          <Link href={`${base}/${m.id}`} className="font-semibold hover:text-brand-600">
                            {m.name}
                          </Link>
                        ) : (
                          <span className="font-semibold">{m.name}</span>
                        )}
                      </Td>
                      <Td>
                        <span className="flex items-center gap-1.5 text-muted">
                          <Phone className="h-3.5 w-3.5 text-brand-600" /> {m.mobile}
                        </span>
                      </Td>
                      <Td className="text-muted">{m.category?.name ?? "—"}</Td>
                      <Td>
                        {f ? (
                          <div className="whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold tabular-nums">{inr(f.amount)}</span>
                              <StatusPill status={f.status} />
                            </div>
                            {f.status === "PAID" && f.paidOn && (
                              <div className="mt-1 flex items-center gap-1 text-xs text-muted">
                                <CalendarCheck className="h-3 w-3 text-emerald-600" aria-hidden /> Paid on {fmtDate(f.paidOn)}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-muted">{plan ? "Not recorded" : "—"}</span>
                        )}
                      </Td>
                      <Td>
                        <StatusPill status={m.status} />
                      </Td>
                      <Td>
                        <div className="flex justify-end gap-1.5">
                          {f?.status === "UNPAID" && can("fees:edit") && (
                            <Modal
                              title={`Record Payment · ${m.name}`}
                              triggerClass="rounded-lg p-2 text-amber-600 hover:bg-amber-50"
                              trigger={
                                <span title="Record fee payment">
                                  <HandCoins className="h-4 w-4" aria-label={`Record fee payment for ${m.name}`} />
                                </span>
                              }
                            >
                              <PayForm action={recordFeePayment.bind(null, slug, f.id)} today={today} amount={inr(f.amount)} modes={modes} />
                            </Modal>
                          )}
                          {see.members && (
                            <Link href={`${base}/${m.id}`} className="rounded-lg p-2 text-brand-600 hover:bg-brand-50" title="View">
                              <Eye className="h-4 w-4" />
                            </Link>
                          )}
                          {can("members:edit") && (
                            <>
                              {m.status !== "INACTIVE" && <CopyInviteButton slug={slug} memberId={m.id} name={m.name} hasOwnPin={!!m.pinHash && !m.mustChangePin} />}
                              <Link href={`${base}/${m.id}/edit`} className="rounded-lg p-2 text-brand-600 hover:bg-brand-50" title="Edit">
                                <Pencil className="h-4 w-4" />
                              </Link>
                              <InlineAction action={setMemberStatus.bind(null, slug)} hidden={{ id: m.id, status: m.status === "INACTIVE" ? "ACTIVE" : "INACTIVE" }} confirm={m.status === "INACTIVE" ? `Re-activate ${m.name}?` : `Deactivate ${m.name}? They will no longer be able to sign in to the member app.`}>
                                <button className={`rounded-lg p-2 ${m.status === "INACTIVE" ? "text-emerald-600 hover:bg-emerald-50" : "text-rose-600 hover:bg-rose-50"}`} title={m.status === "INACTIVE" ? "Activate" : "Deactivate"}>
                                  <Power className="h-4 w-4" />
                                </button>
                              </InlineAction>
                            </>
                          )}
                        </div>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </div>
        <Pagination base={base} params={q} total={total} page={page} size={size} noun="members" />
      </Card>
    </>
  );
}
