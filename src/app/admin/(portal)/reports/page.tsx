import { Building2, IndianRupee, TrendingUp, Users } from "lucide-react";
import { Pagination, paginate } from "@/components/list-tools";
import { SimpleBars } from "@/components/charts";
import { Card, CardHeader, MiniStat, PageHeader, StatusPill, Table, Td, Th } from "@/components/ui";
import { db } from "@/lib/db";
import { ACTIVE } from "@/lib/deactivate";
import { billingMonths, orgStatus } from "@/lib/domain";
import { addMonths, fmtMonth, inr, monthStart, todayUTC } from "@/lib/format";

export const metadata = { title: "Reports" };

export default async function SuperReportsPage({ searchParams }: PageProps<"/admin/reports">) {
  const q = await searchParams;
  const today = todayUTC();
  const start = addMonths(monthStart(today), -11);
  const [orgs, payments, memberCount] = await Promise.all([
    db.organization.findMany({ include: { subscriptionPayments: { where: ACTIVE }, _count: { select: { members: true } } }, orderBy: { name: "asc" } }),
    db.subscriptionPayment.findMany({ where: { month: { gte: start } } }),
    db.member.count(),
  ]);
  const series = Array.from({ length: 12 }, (_, i) => addMonths(start, i)).map((m) => ({
    label: fmtMonth(m).replace(" 20", " '"),
    value: payments.filter((p) => p.month.getTime() === m.getTime()).reduce((a, p) => a + Number(p.amount), 0),
  }));
  const last12 = series.reduce((a, s) => a + s.value, 0);
  const mrr = orgs.filter((o) => ["ACTIVE", "EXPIRING"].includes(orgStatus(o, today))).reduce((a, o) => a + Number(o.monthlyAmount), 0);

  const perOrg = orgs.map((o) => {
    const due = billingMonths(o.startDate, o.endDate < today ? o.endDate : today).length;
    const paid = o.subscriptionPayments.length;
    const received = o.subscriptionPayments.reduce((a, p) => a + Number(p.amount), 0);
    return { o, due, paid, received, outstanding: Math.max(0, due - paid) * Number(o.monthlyAmount) };
  });
  const pg = paginate(perOrg, q, 10);

  return (
    <>
      <PageHeader title="Reports" subtitle="Subscription revenue and organization overview." />
      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MiniStat icon={IndianRupee} tone="green" label="Revenue (last 12 months)" value={inr(last12)} />
        <MiniStat icon={TrendingUp} tone="blue" label="Monthly recurring (active orgs)" value={inr(mrr)} />
        <MiniStat icon={Building2} tone="violet" label="Organizations" value={orgs.length} />
        <MiniStat icon={Users} tone="amber" label="Members across platform" value={memberCount.toLocaleString("en-IN")} />
      </div>
      <Card className="mb-4">
        <CardHeader title="Subscription Revenue by Month" />
        <div className="px-3 pb-3 pt-1">
          <SimpleBars data={series} color="#14b8a6" name="Received" />
        </div>
      </Card>
      <Card>
        <CardHeader title="Collection by Organization" />
        <div className="p-4">
          <Table>
            <thead>
              <tr>
                <Th>Organization</Th>
                <Th>Status</Th>
                <Th>Members</Th>
                <Th>Months Billed</Th>
                <Th>Months Paid</Th>
                <Th className="text-right">Received</Th>
                <Th className="text-right">Outstanding</Th>
              </tr>
            </thead>
            <tbody>
              {pg.items.map(({ o, due, paid, received, outstanding }) => (
                <tr key={o.id}>
                  <Td className="font-semibold">{o.name}</Td>
                  <Td>
                    <StatusPill status={orgStatus(o, today)} />
                  </Td>
                  <Td>{o._count.members}</Td>
                  <Td>{due}</Td>
                  <Td>{paid}</Td>
                  <Td className="text-right font-medium text-emerald-700">{inr(received)}</Td>
                  <Td className={`text-right font-medium ${outstanding ? "text-rose-600" : "text-muted"}`}>{inr(outstanding)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </div>
        <Pagination base="/admin/reports" params={q} total={pg.total} page={pg.page} size={pg.size} noun="organizations" />
      </Card>
    </>
  );
}
