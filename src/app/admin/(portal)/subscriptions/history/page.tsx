import { ReceiptText } from "lucide-react";
import { BrandMark } from "@/components/admin-shell";
import { FilterBar, FilterSelect, Pagination, pageOf, sp } from "@/components/list-tools";
import { Card, EmptyState, PageHeader, StatusPill, Table, Td, Th } from "@/components/ui";
import { db } from "@/lib/db";
import { fmtDate, fmtMonth, inr } from "@/lib/format";
import { fileUrl } from "@/lib/storage";

export const metadata = { title: "Payment History" };

export default async function HistoryPage({ searchParams }: PageProps<"/admin/subscriptions/history">) {
  const params = await searchParams;
  const org = Number(sp(params, "org")) || undefined;
  const from = sp(params, "from");
  const to = sp(params, "to");
  const where = {
    orgId: org,
    month: {
      gte: from && /^\d{4}-\d{2}$/.test(from) ? new Date(`${from}-01T00:00:00Z`) : undefined,
      lte: to && /^\d{4}-\d{2}$/.test(to) ? new Date(`${to}-01T00:00:00Z`) : undefined,
    },
  };
  const { page, size, skip, take } = pageOf(params, 12);
  const [orgs, total, rows, sum] = await Promise.all([
    db.organization.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.subscriptionPayment.count({ where }),
    db.subscriptionPayment.findMany({ where, include: { org: true }, orderBy: [{ month: "desc" }, { paidOn: "desc" }], skip, take }),
    db.subscriptionPayment.aggregate({ where, _sum: { amount: true } }),
  ]);

  return (
    <>
      <PageHeader title="Payment History" subtitle="View the subscription payment records of organizations." back={{ href: "/admin/subscriptions", label: "Subscription Payments" }} />
      <Card>
        <FilterBar base="/admin/subscriptions/history" extra={<span className="ml-auto self-center rounded-xl bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-700">Total: {inr(sum._sum.amount ?? 0)}</span>}>
          <FilterSelect name="org" label="Organization" value={org ? String(org) : ""} options={[{ value: "", label: "All Organizations" }, ...orgs.map((o) => ({ value: String(o.id), label: o.name }))]} />
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-muted">From Month</span>
            <input type="month" name="from" defaultValue={from} className="h-10 rounded-xl border border-line px-3 text-sm" />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-muted">To Month</span>
            <input type="month" name="to" defaultValue={to} className="h-10 rounded-xl border border-line px-3 text-sm" />
          </label>
        </FilterBar>
        <div className="p-4">
          {rows.length === 0 ? (
            <EmptyState icon={ReceiptText} title="No payments recorded" />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>#</Th>
                  <Th>Organization</Th>
                  <Th>Payment Month</Th>
                  <Th className="text-right">Amount</Th>
                  <Th>Status</Th>
                  <Th>Payment Date</Th>
                  <Th>Mode / Ref</Th>
                  <Th>Recorded By</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p, i) => (
                  <tr key={p.id}>
                    <Td>{skip + i + 1}</Td>
                    <Td>
                      <div className="flex items-center gap-3">
                        <BrandMark logo={fileUrl(p.org.logoFileId)} small />
                        <span className="font-semibold">{p.org.name}</span>
                      </div>
                    </Td>
                    <Td>{fmtMonth(p.month)}</Td>
                    <Td className="text-right">{inr(p.amount, { decimals: true })}</Td>
                    <Td>
                      <StatusPill status="PAID" />
                    </Td>
                    <Td>{fmtDate(p.paidOn)}</Td>
                    <Td className="text-muted">
                      {p.mode}
                      {p.reference ? ` · ${p.reference}` : ""}
                    </Td>
                    <Td className="text-muted">{p.recordedBy}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </div>
        <Pagination base="/admin/subscriptions/history" params={params} total={total} page={page} size={size} />
      </Card>
    </>
  );
}
