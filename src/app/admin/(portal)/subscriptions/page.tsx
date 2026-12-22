import { Ban, Building2, CheckCircle2, Clock, History, Pencil, XCircle } from "lucide-react";
import { BrandMark } from "@/components/admin-shell";
import { ActionForm, InlineAction, SubmitButton } from "@/components/form";
import { Modal } from "@/components/client-bits";
import { FilterBar, FilterSelect, Pagination, paginate } from "@/components/list-tools";
import { sp } from "@/components/list-tools";
import { Card, EmptyState, Field, Input, LinkButton, MiniStat, PageHeader, Select, StatusPill, Table, Td, Th } from "@/components/ui";
import { db } from "@/lib/db";
import { subscriptionMonthStatus } from "@/lib/domain";
import { addMonths, dateInput, fmtDate, fmtMonth, inr, monthStart, todayUTC } from "@/lib/format";
import { PAY_MODES } from "@/lib/constants";
import { fileUrl } from "@/lib/storage";
import { markSubscriptionPaid, undoSubscriptionPayment } from "@/server/super";

export const metadata = { title: "Subscription Payments" };

export default async function SubscriptionsPage({ searchParams }: PageProps<"/admin/subscriptions">) {
  const params = await searchParams;
  const today = todayUTC();
  const monthParam = sp(params, "month");
  const month = monthParam && /^\d{4}-\d{2}$/.test(monthParam) ? new Date(`${monthParam}-01T00:00:00.000Z`) : monthStart(today);
  const orgFilter = Number(sp(params, "org")) || 0;
  const statusFilter = sp(params, "status") ?? "";

  const orgs = await db.organization.findMany({ orderBy: { name: "asc" } });
  const payments = await db.subscriptionPayment.findMany({ where: { month } });
  const byOrg = new Map(payments.map((p) => [p.orgId, p]));
  const rows = orgs
    .map((o) => {
      const p = byOrg.get(o.id);
      return { org: o, payment: p, status: subscriptionMonthStatus(month, o, !!p, today) };
    })
    .filter((r) => r.status !== "NOT_BILLABLE");
  const visible = rows.filter((r) => (!orgFilter || r.org.id === orgFilter) && (!statusFilter || r.status === statusFilter));
  const pg = paginate(visible, params, 10);

  const monthOptions = Array.from({ length: 18 }, (_, i) => addMonths(monthStart(today), 3 - i)).map((m) => ({
    value: dateInput(m).slice(0, 7),
    label: fmtMonth(m),
  }));
  const monthKey = dateInput(month).slice(0, 7);

  return (
    <>
      <PageHeader
        title="Subscription Payment Management"
        subtitle="View, record and manage monthly subscription payments for all organizations."
        actions={
          <LinkButton href="/admin/subscriptions/history" variant="primary">
            <History className="h-4 w-4" /> Payment History
          </LinkButton>
        }
      />
      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MiniStat icon={Building2} tone="blue" label="Billable Organizations" value={rows.length} sub={fmtMonth(month)} />
        <MiniStat icon={CheckCircle2} tone="green" label="Paid" value={rows.filter((r) => r.status === "PAID").length} />
        <MiniStat icon={Clock} tone="amber" label="Pending" value={rows.filter((r) => r.status === "PENDING").length} />
        <MiniStat icon={XCircle} tone="rose" label="Overdue" value={rows.filter((r) => r.status === "OVERDUE").length} />
      </div>
      <Card>
        <FilterBar base="/admin/subscriptions">
          <FilterSelect name="org" label="Organization" value={orgFilter ? String(orgFilter) : ""} options={[{ value: "", label: "All Organizations" }, ...orgs.map((o) => ({ value: String(o.id), label: o.name }))]} />
          <FilterSelect name="month" label="Payment Month" value={monthKey} options={monthOptions} />
          <FilterSelect
            name="status"
            label="Status"
            value={statusFilter}
            options={[
              { value: "", label: "All Status" },
              { value: "PAID", label: "Paid" },
              { value: "PENDING", label: "Pending" },
              { value: "OVERDUE", label: "Overdue" },
            ]}
          />
        </FilterBar>
        <div className="p-4">
          {visible.length === 0 ? (
            <EmptyState icon={Building2} title="No organizations to bill" text="No organization has an activation period covering this month, or nothing matches the filters." />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>#</Th>
                  <Th>Organization</Th>
                  <Th className="text-right">Monthly Amount</Th>
                  <Th>Payment Month</Th>
                  <Th>Payment Status</Th>
                  <Th>Payment Date</Th>
                  <Th className="text-right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {pg.items.map((r, i) => (
                  <tr key={r.org.id} className="hover:bg-slate-50/60">
                    <Td>{(pg.page - 1) * pg.size + i + 1}</Td>
                    <Td>
                      <div className="flex items-center gap-3">
                        <BrandMark logo={fileUrl(r.org.logoFileId)} small />
                        <span className="font-semibold">{r.org.name}</span>
                      </div>
                    </Td>
                    <Td className="text-right">{inr(r.payment?.amount ?? r.org.monthlyAmount, { decimals: true })}</Td>
                    <Td>{fmtMonth(month)}</Td>
                    <Td>
                      <StatusPill status={r.status} />
                    </Td>
                    <Td>
                      {r.payment ? fmtDate(r.payment.paidOn) : "—"}
                      {r.payment && <p className="text-xs text-muted">{r.payment.mode}{r.payment.reference ? ` · ${r.payment.reference}` : ""}</p>}
                    </Td>
                    <Td>
                      <div className="flex justify-end gap-1.5">
                        <Modal
                          title={`${r.payment ? "Edit" : "Mark Paid"} – ${r.org.name}`}
                          triggerClass={r.payment ? "rounded-lg bg-brand-50 p-2 text-brand-600 hover:bg-brand-100" : "rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"}
                          trigger={r.payment ? <Pencil className="h-4 w-4" /> : <span className="flex items-center gap-1"><CheckCircle2 className="h-3.5 w-3.5" /> Mark Paid</span>}
                        >
                          <ActionForm action={markSubscriptionPaid} className="space-y-4" closeOnSuccess>
                            <input type="hidden" name="orgId" value={r.org.id} />
                            <input type="hidden" name="month" value={monthKey} />
                            <div className="rounded-xl bg-slate-50 p-3 text-sm">
                              Month: <b>{fmtMonth(month)}</b> · Monthly amount: <b>{inr(r.org.monthlyAmount, { decimals: true })}</b>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                              <Field label="Amount (₹)" required>
                                <Input name="amount" type="number" step="0.01" min="0" required defaultValue={(r.payment?.amount ?? r.org.monthlyAmount).toString()} />
                              </Field>
                              <Field label="Paid On" required>
                                <Input name="paidOn" type="date" required defaultValue={dateInput(r.payment?.paidOn ?? today)} />
                              </Field>
                            </div>
                            <Field label="Mode" required>
                              <Select name="mode" defaultValue={r.payment?.mode ?? "UPI"}>
                                {PAY_MODES.map((m) => (
                                  <option key={m.value} value={m.value}>
                                    {m.label}
                                  </option>
                                ))}
                              </Select>
                            </Field>
                            <Field label="Reference No.">
                              <Input name="reference" defaultValue={r.payment?.reference ?? ""} placeholder="UTR / receipt no." />
                            </Field>
                            <Field label="Notes">
                              <Input name="notes" defaultValue={r.payment?.notes ?? ""} />
                            </Field>
                            <SubmitButton className="w-full" variant="success">
                              <CheckCircle2 className="h-4 w-4" /> Save as Paid
                            </SubmitButton>
                          </ActionForm>
                        </Modal>
                        {r.payment && (
                          <InlineAction action={undoSubscriptionPayment} hidden={{ id: r.payment.id }} confirm="Deactivate this payment record? It leaves the totals and the month shows as unpaid. Record the month again to restore it.">
                            <button className="rounded-lg bg-rose-50 p-2 text-rose-600 hover:bg-rose-100" title="Deactivate payment">
                              <Ban className="h-4 w-4" />
                            </button>
                          </InlineAction>
                        )}
                      </div>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </div>
        <Pagination base="/admin/subscriptions" params={params} total={pg.total} page={pg.page} size={pg.size} noun="organizations" />
      </Card>
    </>
  );
}
