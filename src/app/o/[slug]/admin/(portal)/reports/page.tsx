import Link from "next/link";
import { ArrowRight, Download, FileText } from "lucide-react";
import { FilterBar, FilterSelect, sp, Pagination, paginate } from "@/components/list-tools";
import { Card, CardHeader, PageHeader, Table, Td, Th } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { fyOptions, ledgerFor } from "@/lib/finance-data";
import { fmtDate, inr, num, toNum } from "@/lib/format";

export const metadata = { title: "Reports" };

/** "More →" in a report card's header: opens the full page behind that summary. Hidden when printing. */
function More({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} aria-label={label} className="no-print flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-brand-600 transition hover:bg-brand-50 hover:text-brand-700">
      More <ArrowRight className="h-3.5 w-3.5" />
    </Link>
  );
}

export default async function OrgReports({ params, searchParams }: PageProps<"/o/[slug]/admin/reports">) {
  const { slug } = await params;
  const q = await searchParams;
  const { org } = await requireOrgAdmin(slug, "reports");
  const [opts, l] = await Promise.all([fyOptions(org), ledgerFor(org, sp(q, "fy"))]);
  const fy = l.fy;

  const [plans, feeGroups, events, regGroups, memberGroups, categories, meetings] = await Promise.all([
    db.feePlan.findMany({ where: { orgId: org.id }, orderBy: { periodStart: "desc" }, take: 6 }),
    db.memberFee.groupBy({ by: ["feePlanId", "status"], where: { orgId: org.id }, _sum: { amount: true }, _count: true }),
    db.event.findMany({ where: { orgId: org.id, fromDate: { gte: fy.start, lte: fy.end } }, orderBy: { fromDate: "asc" } }),
    db.eventRegistration.groupBy({ by: ["eventId", "paymentStatus"], where: { orgId: org.id }, _count: true }),
    db.member.groupBy({ by: ["status", "categoryId"], where: { orgId: org.id }, _count: true }),
    db.memberCategory.findMany({ where: { orgId: org.id } }),
    db.meeting.findMany({
      where: { orgId: org.id, status: "COMPLETED", date: { gte: fy.start, lte: fy.end } },
      include: { committee: true, invitees: { select: { attended: true, response: true } } },
      orderBy: { date: "desc" },
    }),
  ]);

  const catTotals = (type: "INCOME" | "EXPENSE") => {
    const m = new Map<string, number>();
    for (const r of l.rows) if (r.type === type) m.set(r.category.name, (m.get(r.category.name) ?? 0) + toNum(r.amount));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  };
  const pgE = paginate(events, q, 6, "epage");
  const pgM = paginate(meetings, q, 6, "mpage");
  const inc = catTotals("INCOME");
  const exp = catTotals("EXPENSE");
  const fee = (planId: number, s: string) => feeGroups.find((g) => g.feePlanId === planId && g.status === s);
  const reg = (eventId: number, s: string) => regGroups.find((g) => g.eventId === eventId && g.paymentStatus === s)?._count ?? 0;
  const catName = (id: number | null) => categories.find((c) => c.id === id)?.name ?? "Uncategorised";
  const byCat = new Map<string, Record<string, number>>();
  for (const g of memberGroups) {
    const k = catName(g.categoryId);
    const row = byCat.get(k) ?? {};
    row[g.status] = (row[g.status] ?? 0) + g._count;
    byCat.set(k, row);
  }

  const admin = `/o/${slug}/admin`;

  return (
    <>
      <PageHeader
        title="Reports"
        subtitle={`Financial year ${fy.label} · open a report for its own filters and PDF download`}
        actions={
          <div className="no-print flex gap-2">
            <a href={`/api/reports/ledger?org=${slug}&fy=${fy.key}`} className="inline-flex h-9 items-center gap-2 rounded-xl border border-brand-200 bg-white px-4 text-sm font-semibold text-brand-700 hover:bg-brand-50">
              <Download className="h-4 w-4" /> Ledger PDF
            </a>
            <a href={`/api/members-pdf?org=${slug}`} className="inline-flex h-9 items-center gap-2 rounded-xl border border-brand-200 bg-white px-4 text-sm font-semibold text-brand-700 hover:bg-brand-50">
              <FileText className="h-4 w-4" /> Members PDF
            </a>
          </div>
        }
      />
      <Card className="no-print mb-4 pb-4">
        <FilterBar base={`/o/${slug}/admin/reports`}>
          <FilterSelect name="fy" label="Financial Year" value={fy.key} options={opts} />
        </FilterBar>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Income vs Expense by Category" action={<More href={`${admin}/reports/income-expense?fy=${fy.key}`} label="More: Income vs Expense report" />} />
          <div className="p-4">
            {(() => {
              const max = Math.max(1, ...inc.map(([, v]) => v), ...exp.map(([, v]) => v));
              const bar = (rows: [string, number][], cls: string, sign: string) =>
                rows.map(([k, v]) => (
                  <li key={sign + k}>
                    <div className="mb-0.5 flex justify-between text-xs">
                      <span className="truncate font-medium text-ink">{k}</span>
                      <span className="font-semibold tabular-nums">
                        {sign}
                        {inr(v)}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-100">
                      <div className={`h-1.5 rounded-full ${cls}`} style={{ width: `${Math.max(1.5, (v / max) * 100)}%` }} />
                    </div>
                  </li>
                ));
              return (
                <div className="space-y-3">
                  <div>
                    <h3 className="mb-1.5 text-xs font-bold uppercase tracking-wide text-emerald-700">Income</h3>
                    <ul className="space-y-1.5">{inc.length ? bar(inc, "bg-gradient-to-r from-emerald-400 to-teal-600", "+") : <li className="text-sm text-muted">No income.</li>}</ul>
                  </div>
                  <div>
                    <h3 className="mb-1.5 text-xs font-bold uppercase tracking-wide text-rose-600">Expense</h3>
                    <ul className="space-y-1.5">{exp.length ? bar(exp, "bg-gradient-to-r from-rose-400 to-pink-600", "−") : <li className="text-sm text-muted">No expenses.</li>}</ul>
                  </div>
                </div>
              );
            })()}
          </div>
        </Card>
        <Card>
          <CardHeader title="Financial Summary" action={<More href={`${admin}/reports/summary?fy=${fy.key}`} label="More: Financial Summary report" />} />
          <div className="p-4">
            <Table className="[&_table]:min-w-0">
              <tbody>
                <tr>
                  <Td>Opening balance</Td>
                  <Td className="text-right font-semibold">{inr(l.totals.opening)}</Td>
                </tr>
                {inc.map(([k, v]) => (
                  <tr key={`i${k}`}>
                    <Td className="pl-8 text-muted">+ {k}</Td>
                    <Td className="text-right text-emerald-700">{num(v)}</Td>
                  </tr>
                ))}
                <tr className="bg-emerald-50/50">
                  <Td className="font-semibold">Total income</Td>
                  <Td className="text-right font-bold text-emerald-700">{inr(l.totals.income)}</Td>
                </tr>
                {exp.map(([k, v]) => (
                  <tr key={`e${k}`}>
                    <Td className="pl-8 text-muted">− {k}</Td>
                    <Td className="text-right text-rose-600">{num(v)}</Td>
                  </tr>
                ))}
                <tr className="bg-rose-50/50">
                  <Td className="font-semibold">Total expense</Td>
                  <Td className="text-right font-bold text-rose-600">{inr(l.totals.expense)}</Td>
                </tr>
                <tr className="bg-brand-50/60">
                  <Td className="font-bold">Closing balance (Bank {inr(l.totals.bank)} · Cash {inr(l.totals.cash)})</Td>
                  <Td className="text-right font-extrabold">{inr(l.totals.balance)}</Td>
                </tr>
              </tbody>
            </Table>
          </div>
        </Card>

        <Card>
          <CardHeader title="Membership Fee Collection" action={<More href={`${admin}/reports/fees?plan=all`} label="More: Membership Fee Collection report" />} />
          <div className="p-4">
            <Table className="[&_table]:min-w-0">
              <thead>
                <tr>
                  <Th>Plan</Th>
                  <Th className="text-right">Paid</Th>
                  <Th className="text-right">Not Paid</Th>
                  <Th className="text-right">Collected</Th>
                  <Th className="text-right">Outstanding</Th>
                </tr>
              </thead>
              <tbody>
                {plans.map((p) => (
                  <tr key={p.id}>
                    <Td>
                      <div className="font-medium">{p.name}</div>
                      <div className="text-xs text-muted">
                        {fmtDate(p.periodStart)} – {fmtDate(p.periodEnd)}
                      </div>
                    </Td>
                    <Td className="text-right">{fee(p.id, "PAID")?._count ?? 0}</Td>
                    <Td className="text-right">{fee(p.id, "UNPAID")?._count ?? 0}</Td>
                    <Td className="text-right font-semibold text-emerald-700">{inr(toNum(fee(p.id, "PAID")?._sum.amount))}</Td>
                    <Td className="text-right font-semibold text-amber-600">{inr(toNum(fee(p.id, "UNPAID")?._sum.amount))}</Td>
                  </tr>
                ))}
                {plans.length === 0 && (
                  <tr>
                    <Td colSpan={5} className="text-center text-muted">
                      No fee plans.
                    </Td>
                  </tr>
                )}
              </tbody>
            </Table>
          </div>
        </Card>

        <Card>
          <CardHeader title="Event Collection" action={<More href={`${admin}/reports/events?fy=${fy.key}`} label="More: Event Collection report" />} />
          <div className="p-4">
            <Table className="[&_table]:min-w-0">
              <thead>
                <tr>
                  <Th>Event</Th>
                  <Th className="text-right">Registered</Th>
                  <Th className="text-right">Paid</Th>
                  <Th className="text-right">Not Paid</Th>
                  <Th className="text-right">Collected</Th>
                </tr>
              </thead>
              <tbody>
                {pgE.items.map((e) => {
                  const paid = reg(e.id, "PAID");
                  return (
                    <tr key={e.id}>
                      <Td>
                        <div className="font-medium">{e.name}</div>
                        <div className="text-xs text-muted">{fmtDate(e.fromDate)}</div>
                      </Td>
                      <Td className="text-right">{paid + reg(e.id, "UNPAID")}</Td>
                      <Td className="text-right">{paid}</Td>
                      <Td className="text-right">{toNum(e.amount) ? reg(e.id, "UNPAID") : "–"}</Td>
                      <Td className="text-right font-semibold text-emerald-700">{toNum(e.amount) ? inr(toNum(e.amount) * paid) : "Free"}</Td>
                    </tr>
                  );
                })}
                {events.length === 0 && (
                  <tr>
                    <Td colSpan={5} className="text-center text-muted">
                      No events in this year.
                    </Td>
                  </tr>
                )}
              </tbody>
            </Table>
          </div>
          <Pagination base={`/o/${slug}/admin/reports`} params={q} total={pgE.total} page={pgE.page} size={pgE.size} param="epage" noun="events" />
        </Card>

        <Card>
          <CardHeader title="Members by Category" action={<More href={`${admin}/reports/members`} label="More: Members by Category report" />} />
          <div className="p-4">
            <Table className="[&_table]:min-w-0">
              <thead>
                <tr>
                  <Th>Category</Th>
                  <Th className="text-right">Active</Th>
                  <Th className="text-right">Pending</Th>
                  <Th className="text-right">Expired</Th>
                  <Th className="text-right">Inactive</Th>
                </tr>
              </thead>
              <tbody>
                {[...byCat.entries()].map(([k, r]) => (
                  <tr key={k}>
                    <Td className="font-medium">{k}</Td>
                    <Td className="text-right">{r.ACTIVE ?? 0}</Td>
                    <Td className="text-right">{r.PENDING ?? 0}</Td>
                    <Td className="text-right">{r.EXPIRED ?? 0}</Td>
                    <Td className="text-right">{r.INACTIVE ?? 0}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
        </Card>

        <Card>
          <CardHeader title="Meeting Attendance" action={<More href={`${admin}/reports/attendance?fy=${fy.key}`} label="More: Meeting Attendance report" />} />
          <div className="p-4">
            <Table className="[&_table]:min-w-0">
              <thead>
                <tr>
                  <Th>Meeting</Th>
                  <Th className="text-right">Invited</Th>
                  <Th className="text-right">Accepted</Th>
                  <Th className="text-right">Attended</Th>
                </tr>
              </thead>
              <tbody>
                {pgM.items.map((m) => (
                  <tr key={m.id}>
                    <Td>
                      <div className="font-medium">{m.title}</div>
                      <div className="text-xs text-muted">
                        {m.committee?.name ?? "General Body"} · {fmtDate(m.date)}
                      </div>
                    </Td>
                    <Td className="text-right">{m.invitees.length}</Td>
                    <Td className="text-right">{m.invitees.filter((i) => i.response === "ACCEPTED").length}</Td>
                    <Td className="text-right font-semibold">
                      {m.invitees.filter((i) => i.attended).length}
                      <span className="text-xs text-muted"> ({m.invitees.length ? Math.round((m.invitees.filter((i) => i.attended).length / m.invitees.length) * 100) : 0}%)</span>
                    </Td>
                  </tr>
                ))}
                {meetings.length === 0 && (
                  <tr>
                    <Td colSpan={4} className="text-center text-muted">
                      No completed meetings in this year.
                    </Td>
                  </tr>
                )}
              </tbody>
            </Table>
          </div>
          <Pagination base={`/o/${slug}/admin/reports`} params={q} total={pgM.total} page={pgM.page} size={pgM.size} param="mpage" noun="meetings" />
        </Card>
      </div>
    </>
  );
}
