import Link from "next/link";
import { Pagination, paginate } from "@/components/list-tools";
import { notFound } from "next/navigation";
import { ExternalLink, KeyRound, Pencil, Smartphone } from "lucide-react";
import { BrandMark } from "@/components/admin-shell";
import { ActionForm, SubmitButton } from "@/components/form";
import { Modal } from "@/components/client-bits";
import { Avatar, Card, CardHeader, DL, Field, Input, LinkButton, PageHeader, Pill, StatusPill, Table, Td, Th } from "@/components/ui";
import { db } from "@/lib/db";
import { ACTIVE } from "@/lib/deactivate";
import { billingMonths, orgStatus, subscriptionMonthStatus } from "@/lib/domain";
import { fmtDate, fmtMonth, inr, todayUTC } from "@/lib/format";
import { normalizePermissions, permissionSummary } from "@/lib/permissions";
import { fileUrl } from "@/lib/storage";
import { resetOrgUserPassword } from "@/server/super";

export default async function OrgDetailPage({ params, searchParams }: PageProps<"/admin/organizations/[id]">) {
  const { id } = await params;
  const q = await searchParams;
  const org = await db.organization.findUnique({
    where: { id: Number(id) || 0 },
    include: { users: { where: ACTIVE, orderBy: { id: "asc" } }, subscriptionPayments: { where: ACTIVE }, _count: { select: { members: true, events: { where: ACTIVE }, notices: { where: ACTIVE } } } },
  });
  if (!org) notFound();
  const today = todayUTC();
  const st = orgStatus(org, today);
  const paid = new Map(org.subscriptionPayments.map((p) => [p.month.getTime(), p]));
  const months = billingMonths(org.startDate, org.endDate).filter((m) => m <= today || paid.has(m.getTime()));
  const totalPaid = org.subscriptionPayments.reduce((a, p) => a + Number(p.amount), 0);
  const pgM = paginate(months.slice().reverse(), q, 12, "mpage");
  const pgU = paginate(org.users, q, 5, "upage");

  return (
    <>
      <PageHeader
        title={org.name}
        subtitle={`Organization ID #${org.id}`}
        back={{ href: "/admin/organizations", label: "Organizations" }}
        actions={
          <LinkButton href={`/admin/organizations/${org.id}/edit`}>
            <Pencil className="h-4 w-4" /> Edit
          </LinkButton>
        }
      />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="p-5 xl:col-span-2">
          <div className="mb-4 flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-50">
              <BrandMark logo={fileUrl(org.logoFileId)} />
            </div>
            <div>
              <h2 className="text-lg font-bold">{org.name}</h2>
              <StatusPill status={st} />
            </div>
          </div>
          <DL
            items={[
              ["Registration No.", org.regNo],
              ["Monthly Amount", inr(org.monthlyAmount, { decimals: true })],
              ["Activation Start", fmtDate(org.startDate)],
              ["Activation End", fmtDate(org.endDate)],
              ["UPI ID", org.upiId],
              ["Members / Events / Notices", `${org._count.members} / ${org._count.events} / ${org._count.notices}`],
              ["Total Subscription Received", inr(totalPaid)],
              ["Created", fmtDate(org.createdAt)],
            ]}
          />
          <div className="mt-4 flex flex-wrap gap-3">
            <Link href={`/o/${org.slug}/admin/login`} target="_blank" className="inline-flex items-center gap-2 rounded-xl bg-brand-50 px-4 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-100">
              <ExternalLink className="h-4 w-4" /> Admin portal: /o/{org.slug}/admin
            </Link>
            <Link href={`/o/${org.slug}/app/login`} target="_blank" className="inline-flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-100">
              <Smartphone className="h-4 w-4" /> Member app: /o/{org.slug}/app
            </Link>
          </div>
        </Card>
        <Card>
          <CardHeader title="Admin Users" />
          <ul className="divide-y divide-line p-4 pt-3">
            {pgU.items.map((u) => (
              <li key={u.id} className="flex items-center justify-between gap-3 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar src={fileUrl(u.photoFileId)} name={u.name} size={36} />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">{u.name}</p>
                    <p className="text-xs text-muted">
                      @{u.username} · {permissionSummary(normalizePermissions(u.permissions))}
                    </p>
                    {!u.isActive && <Pill tone="red">Disabled</Pill>}
                  </div>
                </div>
                <Modal title={`Reset password – ${u.name}`} variant="soft" size="sm" trigger={<><KeyRound className="h-3.5 w-3.5" /> Reset</>}>
                  <ActionForm action={resetOrgUserPassword} className="space-y-4">
                      <input type="hidden" name="userId" value={u.id} />
                      <Field label="Temporary password" hint="Min 8 characters" required>
                        <Input name="password" required minLength={8} />
                      </Field>
                      <SubmitButton className="w-full">Reset Password</SubmitButton>
                  </ActionForm>
                </Modal>
              </li>
            ))}
          </ul>
          <Pagination base={`/admin/organizations/${org.id}`} params={q} total={pgU.total} page={pgU.page} size={pgU.size} param="upage" noun="users" />
        </Card>
      </div>
      <Card className="mt-4">
        <CardHeader title="Subscription Months" action={<Link href={`/admin/subscriptions/history?org=${org.id}`} className="text-sm font-semibold text-brand-600">Payment history →</Link>} />
        <div className="p-4">
          <Table>
            <thead>
              <tr>
                <Th>Month</Th>
                <Th className="text-right">Amount</Th>
                <Th>Status</Th>
                <Th>Paid On</Th>
                <Th>Mode / Reference</Th>
              </tr>
            </thead>
            <tbody>
              {pgM.items.map((m) => {
                  const p = paid.get(m.getTime());
                  return (
                    <tr key={m.getTime()}>
                      <Td className="font-medium">{fmtMonth(m)}</Td>
                      <Td className="text-right">{inr(p?.amount ?? org.monthlyAmount, { decimals: true })}</Td>
                      <Td>
                        <StatusPill status={subscriptionMonthStatus(m, org, !!p, today)} />
                      </Td>
                      <Td>{p ? fmtDate(p.paidOn) : "—"}</Td>
                      <Td className="text-muted">{p ? `${p.mode}${p.reference ? ` · ${p.reference}` : ""}` : "—"}</Td>
                    </tr>
                  );
                })}
            </tbody>
          </Table>
        </div>
        <Pagination base={`/admin/organizations/${org.id}`} params={q} total={pgM.total} page={pgM.page} size={pgM.size} param="mpage" noun="months" />
      </Card>
    </>
  );
}
