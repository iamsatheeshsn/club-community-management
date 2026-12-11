import { Download, Plus } from "lucide-react";
import { FilterBar, FilterSelect, sp, Pagination, paginate } from "@/components/list-tools";
import { Card, LinkButton, Table, Td, Th } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { fmtDate, inr, num, toNum } from "@/lib/format";
import { fyOptions, ledgerFor } from "@/lib/finance-data";

export const metadata = { title: "Ledger" };

export default async function LedgerPage({ params, searchParams }: PageProps<"/o/[slug]/admin/finance/ledger">) {
  const { slug } = await params;
  const q = await searchParams;
  const { org, can } = await requireOrgAdmin(slug);
  const [opts, l] = await Promise.all([fyOptions(org), ledgerFor(org, sp(q, "fy"))]);
  const base = `/o/${slug}/admin/finance`;
  const pg = paginate(l.rows, q, 15);
  return (
    <Card>
      <FilterBar
        base={`${base}/ledger`}
        extra={
          <div className="ml-auto flex gap-2">
            {can("finance:write") && (
              <>
                <LinkButton href={`${base}/income/new`} variant="outline"><Plus className="h-4 w-4" /> Add Income</LinkButton>
                <LinkButton href={`${base}/expense/new`} variant="outline"><Plus className="h-4 w-4" /> Add Expense</LinkButton>
              </>
            )}
            <a href={`/api/export/ledger?org=${slug}&fy=${l.fy.key}`} className="flex h-10 items-center gap-2 rounded-xl border border-line bg-white px-3 text-sm font-semibold hover:bg-slate-50"><Download className="h-4 w-4" /> Export</a>
          </div>
        }
      >
        <FilterSelect name="fy" label="Financial Year" value={l.fy.key} options={opts} />
      </FilterBar>
      <div className="p-4">
        <h2 className="mb-3 text-base font-bold">Financial Ledger · FY {l.fy.label}</h2>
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
              <Th className="text-right">Balance (₹)</Th>
            </tr>
          </thead>
          <tbody>
            <tr className="bg-slate-50/50">
              <Td>–</Td>
              <Td>{fmtDate(l.fy.start)}</Td>
              <Td>–</Td>
              <Td className="font-semibold">Opening Balance</Td>
              <Td className="text-muted">Bank {inr(l.opening.bank)} · Cash {inr(l.opening.cash)}</Td>
              <Td className="text-right">–</Td>
              <Td className="text-right">–</Td>
              <Td className="text-right font-bold">{num(l.totals.opening)}</Td>
            </tr>
            {pg.items.map((r, i) => (
              <tr key={r.id} className="hover:bg-slate-50/60">
                <Td>{(pg.page - 1) * pg.size + i + 1}</Td>
                <Td className="whitespace-nowrap">{fmtDate(r.date)}</Td>
                <Td className="text-muted">{r.refNo}</Td>
                <Td className="font-medium">{r.category.name}</Td>
                <Td className="max-w-xs truncate">{r.description || r.party}</Td>
                <Td className="text-right font-semibold text-emerald-700">{r.type === "INCOME" ? num(r.amount) : "–"}</Td>
                <Td className="text-right font-semibold text-rose-600">{r.type === "EXPENSE" ? num(r.amount) : "–"}</Td>
                <Td className="text-right font-bold">{num(r.balance)}</Td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-brand-50/60 font-bold">
              <Td colSpan={5} className="text-right">Total</Td>
              <Td className="text-right text-emerald-700">{inr(l.totals.income)}</Td>
              <Td className="text-right text-rose-600">{inr(l.totals.expense)}</Td>
              <Td className="text-right">{inr(l.rows.length ? toNum(l.rows[l.rows.length - 1].balance) : l.totals.opening)}</Td>
            </tr>
          </tfoot>
        </Table>
      </div>
      <Pagination base={`${base}/ledger`} params={q} total={pg.total} page={pg.page} size={pg.size} noun="entries" />
    </Card>
  );
}
