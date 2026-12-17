import Link from "next/link";
import { CheckCircle2, Clock, Eye, FileText, Pencil, Phone, Plus, Power, UserPlus, Users } from "lucide-react";
import { InlineAction } from "@/components/form";
import { FilterBar, FilterSelect, Pagination, pageOf, sp } from "@/components/list-tools";
import { Avatar, Card, EmptyState, LinkButton, MiniStat, PageHeader, StatusPill, Table, Td, Th } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { monthStart, todayUTC } from "@/lib/format";
import { currentFeePlan } from "@/lib/org";
import { fileUrl } from "@/lib/storage";
import { setMemberStatus } from "@/server/members";
import { CopyInviteButton } from "./copy-invite";
import type { Prisma } from "@/generated/prisma/client";

export const metadata = { title: "Members" };

export default async function MembersPage({ params, searchParams }: PageProps<"/o/[slug]/admin/members">) {
  const { slug } = await params;
  const q = await searchParams;
  const { org, can } = await requireOrgAdmin(slug);
  const base = `/o/${slug}/admin/members`;
  const search = sp(q, "q") ?? "";
  const status = sp(q, "status") ?? "";
  const category = Number(sp(q, "category")) || undefined;
  const fee = sp(q, "fee") ?? "";
  const plan = await currentFeePlan(org.id);

  const where: Prisma.MemberWhereInput = {
    orgId: org.id,
    status: status ? (status as "ACTIVE") : undefined,
    categoryId: category,
    ...(search ? { OR: [{ name: { contains: search } }, { membershipCode: { contains: search } }, { mobile: { contains: search.replace(/\s+/g, "") } }] } : {}),
    ...(plan && fee ? { fees: fee === "NONE" ? { none: { feePlanId: plan.id } } : { some: { feePlanId: plan.id, status: fee as "PAID" } } } : {}),
  };
  const { page, size, skip, take } = pageOf(q, 10);
  const [total, members, categories, allCount, paidCount, pendingCount, newCount] = await Promise.all([
    db.member.count({ where }),
    db.member.findMany({ where, orderBy: { membershipCode: "asc" }, skip, take, include: { category: true, fees: plan ? { where: { feePlanId: plan.id } } : false } }),
    db.memberCategory.findMany({ where: { orgId: org.id }, orderBy: { name: "asc" } }),
    db.member.count({ where: { orgId: org.id } }),
    plan ? db.memberFee.count({ where: { orgId: org.id, feePlanId: plan.id, status: "PAID" } }) : 0,
    plan ? db.memberFee.count({ where: { orgId: org.id, feePlanId: plan.id, status: "PENDING" } }) : 0,
    db.member.count({ where: { orgId: org.id, joinedAt: { gte: monthStart(todayUTC()) } } }),
  ]);
  const exportQs = new URLSearchParams(Object.entries({ q: search, status, category: category ? String(category) : "", fee }).filter(([, v]) => v)).toString();

  return (
    <>
      <PageHeader
        title="Member Management"
        subtitle="Add, manage and maintain organization member records."
        actions={
          can("members:write") && (
            <LinkButton href={`${base}/new`}>
              <Plus className="h-4 w-4" /> Add Member
            </LinkButton>
          )
        }
      />
      <div className="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MiniStat icon={Users} tone="blue" label="Total Members" value={allCount} />
        <MiniStat icon={CheckCircle2} tone="green" label="Fees Paid" value={paidCount} sub={plan?.name} />
        <MiniStat icon={Clock} tone="amber" label="Fees Pending" value={pendingCount} sub={plan?.name} />
        <MiniStat icon={UserPlus} tone="violet" label="New Members" value={newCount} sub="This month" />
      </div>
      <Card>
        <FilterBar
          base={base}
          q={search}
          qPlaceholder="Search by Member ID, Name or Mobile"
          extra={
            <a href={`/api/members-pdf?org=${slug}${exportQs ? `&${exportQs}` : ""}`} className="flex h-10 items-center gap-2 rounded-xl border border-line bg-white px-3 text-sm font-semibold text-ink hover:bg-slate-50" title="Download the filtered member list as a PDF, with photos">
              <FileText className="h-4 w-4 text-rose-600" /> Export PDF
            </a>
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
          {plan && (
            <FilterSelect
              name="fee"
              label="Fee Status"
              value={fee}
              options={[
                { value: "", label: "Any" },
                { value: "PAID", label: "Paid" },
                { value: "PENDING", label: "Pending" },
                { value: "NONE", label: "Not assigned" },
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
                        <Link href={`${base}/${m.id}`} className="font-semibold hover:text-brand-600">
                          {m.name}
                        </Link>
                      </Td>
                      <Td>
                        <span className="flex items-center gap-1.5 text-muted">
                          <Phone className="h-3.5 w-3.5 text-brand-600" /> {m.mobile}
                        </span>
                      </Td>
                      <Td className="text-muted">{m.category?.name ?? "—"}</Td>
                      <Td>{f ? <StatusPill status={f.status} /> : <span className="text-xs text-muted">—</span>}</Td>
                      <Td>
                        <StatusPill status={m.status} />
                      </Td>
                      <Td>
                        <div className="flex justify-end gap-1.5">
                          <Link href={`${base}/${m.id}`} className="rounded-lg p-2 text-brand-600 hover:bg-brand-50" title="View">
                            <Eye className="h-4 w-4" />
                          </Link>
                          {can("members:write") && (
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
