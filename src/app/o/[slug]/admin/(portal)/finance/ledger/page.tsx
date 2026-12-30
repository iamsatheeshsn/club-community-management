import { Download, Plus } from "lucide-react";
import { FilterBar, FilterSelect, sp, Pagination, paginate } from "@/components/list-tools";
import { PeriodFields } from "@/components/period-fields";
import { Card, LinkButton, Notice, Table, Td, Th } from "@/components/ui";
import { db } from "@/lib/db";
import { requireOrgAdmin } from "@/lib/auth/session";
import { fmtDate, inr, num, toNum } from "@/lib/format";
import { ledgerFor, tabFyOptions, tabPeriod } from "@/lib/finance-data";

export const metadata = { title: "Ledger" };

export default async function LedgerPage({ params, searchParams }: PageProps<"/o/[slug]/admin/finance/ledger">) {
  const { slug } = await params;
  const q = await searchParams;
  const { org, can } = await requireOrgAdmin(slug, "finance");
  const { period, fy } = tabPeriod(org, (k) => sp(q, k));
  // Category comes from Settings › Master Data (income and expense categories)
  const categories = await db.financeCategory.findMany({ where: { orgId: org.id }, orderBy: [{ type: "asc" }, { name: "asc" }] });
  const cat = categories.find((c) => c.id === Number(sp(q, "category")));
  const [opts, l] = await Promise.all([tabFyOptions(org), ledgerFor(org, period, cat?.id)]);
  const pdfQs = new URLSearchParams({ org: slug, fy, ...(period.from ? { from: period.from } : {}), ...(period.to ? { to: period.to } : {}), ...(cat ? { category: String(cat.id) } : {}) });
  const catOptions = [
    { value: "", label: "All Categories" },
    ...categories.map((c) => ({ value: String(c.id), label: `${c.name} · ${c.type === "INCOME" ? "Income" : "Expense"}` })),
  ];
  const closing = l.rows.length ? toNum(l.rows[l.rows.length - 1].balance) : l.totals.opening;
  const base = `/o/${slug}/admin/finance`;
  const pg = paginate(l.rows, q, 15);
  return (
    <Card>
      <FilterBar
        base={`${base}/ledger`}
        extra={
          <div className="ml-auto flex flex-wrap gap-2">
            {can("finance:create") && (
              <>
                <LinkButton href={`${base}/income/new`} variant="outline"><Plus className="h-4 w-4" /> Add Income</LinkButton>
                <LinkButton href={`${base}/expense/new`} variant="outline"><Plus className="h-4 w-4" /> Add Expense</LinkButton>
              </>
            )}
            <a href={`/api/reports/ledger?${pdfQs}`} className="flex h-9 items-center gap-2 rounded-xl border border-line bg-white px-3 text-sm font-semibold hover:bg-slate-50"><Download className="h-4 w-4" /> Download PDF</a>
          </div>
        }
      >
        <PeriodFields fy={fy} fyOptions={opts} from={period.from} to={period.to} />
        <FilterSelect name="category" label="Category" value={cat ? String(cat.id) : ""} options={catOptions} />
      </FilterBar>
      <div className="p-4">
        {period.error && <div className="mb-3"><Notice tone="red">{period.error}</Notice></div>}
        <h2 className="mb-3 text-base font-bold">
          Financial Ledger · {period.label}
          {cat && <span className="ml-2 text-sm font-semibold text-brand-600">· {cat.name}</span>}
        </h2>
        {cat && <p className="-mt-2 mb-3 text-xs text-muted">Showing only “{cat.name}” entries, so the running balance column is hidden. Choose All Categories to see balances.</p>}
        <Table>
          <thead>
            <tr>
              <Th>#</Th>
              <Th>Date</Th>
              <Th>Ref No.</Th>
              <Th>Category</Th>
              <Th>Description</Th>
              <Th className="text-right">Income (₹)</Th>
              <Th className="text-right">Expense (₹)</Th>
              {!l.byCategory && <Th className="text-right">Balance (₹)</Th>}
            </tr>
          </thead>
          <tbody>
            {!l.byCategory && <tr className="bg-slate-50/50">
              <Td>–</Td>
              <Td>{l.openingDate ? fmtDate(l.openingDate) : "–"}</Td>
              <Td>–</Td>
              <Td className="font-semibold">Opening Balance</Td>
              <Td className="text-muted">Bank {inr(l.opening.bank)} · Cash {inr(l.opening.cash)}</Td>
              <Td className="text-right">–</Td>
              <Td className="text-right">–</Td>
              <Td className="text-right font-bold">{num(l.totals.opening)}</Td>
            </tr>}
            {pg.items.map((r, i) => (
              <tr key={r.id} className="hover:bg-slate-50/60">
                <Td>{(pg.page - 1) * pg.size + i + 1}</Td>
                <Td className="whitespace-nowrap">{fmtDate(r.date)}</Td>
                <Td className="text-muted">{r.refNo}</Td>
                <Td className="font-medium">{r.category.name}</Td>
                <Td className="max-w-xs truncate">{r.description || r.party}</Td>
                <Td className="text-right font-semibold text-emerald-700">{r.type === "INCOME" ? num(r.amount) : "–"}</Td>
                <Td className="text-right font-semibold text-rose-600">{r.type === "EXPENSE" ? num(r.amount) : "–"}</Td>
                {!l.byCategory && <Td className="text-right font-bold">{num(r.balance)}</Td>}
              </tr>
            ))}
            {pg.items.length === 0 && (
              <tr>
                <Td colSpan={8} className="py-8 text-center text-muted">No entries for these filters.</Td>
              </tr>
            )}
          </tbody>
          <tfoot>
            <tr className="bg-brand-50/60 font-bold">
              <Td colSpan={5} className="text-right">Total</Td>
              <Td className="text-right text-emerald-700">{inr(l.totals.income)}</Td>
              <Td className="text-right text-rose-600">{inr(l.totals.expense)}</Td>
              {!l.byCategory && <Td className="text-right">{inr(closing)}</Td>}
            </tr>
          </tfoot>
        </Table>
      </div>
      <Pagination base={`${base}/ledger`} params={q} total={pg.total} page={pg.page} size={pg.size} noun="entries" />
    </Card>
  );
}
