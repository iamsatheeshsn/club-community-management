import Link from "next/link";
import { Landmark, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import { IncomeExpenseBars } from "@/components/charts";
import { FilterBar, FilterSelect, sp } from "@/components/list-tools";
import { Card, CardHeader, MiniStat } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { latestBankReconciliation } from "@/lib/bank";
import { BankReconciliationSection } from "./bank-reconciliation";
import { addMonths, fmtDate, fmtMonth, inr, toNum } from "@/lib/format";
import { fyOptions, ledgerFor } from "@/lib/finance-data";

export const metadata = { title: "Finance" };

export default async function FinanceSummaryPage({ params, searchParams }: PageProps<"/o/[slug]/admin/finance">) {
  const { slug } = await params;
  const q = await searchParams;
  const { org, can } = await requireOrgAdmin(slug);
  const fyKey = sp(q, "fy");
  const [opts, l, bank] = await Promise.all([fyOptions(org), ledgerFor(org, fyKey), latestBankReconciliation(org.id)]);
  const months = Array.from({ length: 12 }, (_, i) => addMonths(l.fy.start, i));
  const monthly = months.map((m) => {
    const end = addMonths(m, 1);
    const rows = l.rows.filter((r) => r.date >= m && r.date < end);
    return {
      month: fmtMonth(m).split(" ")[0],
      income: rows.filter((r) => r.type === "INCOME").reduce((a, r) => a + toNum(r.amount), 0),
      expense: rows.filter((r) => r.type === "EXPENSE").reduce((a, r) => a + toNum(r.amount), 0),
    };
  });
  const byCat = (type: "INCOME" | "EXPENSE") => {
    const m = new Map<string, number>();
    for (const r of l.rows) if (r.type === type) m.set(r.category.name, (m.get(r.category.name) ?? 0) + toNum(r.amount));
    const total = [...m.values()].reduce((a, b) => a + b, 0);
    return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([name, v]) => ({ name, v, pct: total ? (v / total) * 100 : 0 }));
  };

  return (
    <div className="space-y-4">
      <Card>
        <FilterBar base={`/o/${slug}/admin/finance`}>
          <FilterSelect name="fy" label="Financial Year" value={l.fy.key} options={opts} />
        </FilterBar>
        <div className="h-5" />
      </Card>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MiniStat icon={TrendingUp} tone="green" label="Total Income" value={inr(l.totals.income)} />
        <MiniStat icon={TrendingDown} tone="rose" label="Total Expense" value={inr(l.totals.expense)} />
        <MiniStat icon={Wallet} tone="blue" label="Balance" value={inr(l.totals.balance)} sub={`Opening ${inr(l.totals.opening)}`} />
        {/* Total in Bank comes from the latest uploaded bank reconciliation statement (section below) */}
        <MiniStat
          icon={Landmark}
          tone="sky"
          label="Total in Bank"
          value={bank ? inr(bank.bankBalance, { decimals: true }) : "—"}
          sub={
            <Link href="#bank-reconciliation" className="hover:text-brand-600 hover:underline">
              {bank ? `As per statement of ${fmtDate(bank.statementDate)}` : "Upload a bank reconciliation statement"}
            </Link>
          }
        />
      </div>
      <Card>
        <CardHeader title={`Monthly Overview · FY ${l.fy.label}`} />
        <div className="px-3 pb-3 pt-1">
          <IncomeExpenseBars data={monthly} />
        </div>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        {(["INCOME", "EXPENSE"] as const).map((t) => (
          <Card key={t}>
            <CardHeader title={t === "INCOME" ? "Income by Category" : "Expense by Category"} />
            <ul className="space-y-2 p-4 pt-3">
              {byCat(t).length === 0 && <li className="text-sm text-muted">No records in this year.</li>}
              {byCat(t).map((c) => (
                <li key={c.name}>
                  <div className="mb-0.5 flex justify-between text-xs">
                    <span className="font-medium text-ink">{c.name}</span>
                    <span className="font-semibold tabular-nums">{inr(c.v)}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100">
                    <div className={`h-1.5 rounded-full bg-gradient-to-r ${t === "INCOME" ? "from-emerald-400 to-teal-600" : "from-brand-400 to-indigo-600"}`} style={{ width: `${Math.max(2, c.pct)}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
      <BankReconciliationSection slug={slug} orgId={org.id} q={q} canWrite={can("finance:write")} />
    </div>
  );
}
