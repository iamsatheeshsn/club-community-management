import { MobileTitle } from "@/components/mobile-shell";
import { Pagination, paginate, sp } from "@/components/list-tools";
import { Notice } from "@/components/ui";
import { requireMember } from "@/lib/auth/session";
import { fyOptions, ledgerFor } from "@/lib/finance-data";
import { fmtDate, inr, num } from "@/lib/format";

export const metadata = { title: "Financial Ledger" };

export default async function MemberLedger({ params, searchParams }: PageProps<"/o/[slug]/app/ledger">) {
  const { slug } = await params;
  const q = await searchParams;
  const { org } = await requireMember(slug);
  if (!org.ledgerVisibleToMembers)
    return (
      <>
        <MobileTitle title="Financial Ledger" back={`/o/${slug}/app/more`} />
        <Notice tone="blue">The financial ledger is not shared with members by this organization.</Notice>
      </>
    );
  const [opts, l] = await Promise.all([fyOptions(org), ledgerFor(org, sp(q, "fy"))]);
  const pg = paginate([...l.rows].reverse(), q, 15);
  return (
    <>
      <MobileTitle title="Financial Ledger" subtitle={`Closing balance ${inr(l.totals.balance)}`} back={`/o/${slug}/app/more`}>
        <form className="mb-2.5 flex gap-2">
          <select name="fy" defaultValue={l.fy.key} className="h-8 flex-1 rounded-lg border-0 bg-white/95 px-2.5 text-xs font-semibold text-ink">
            {opts.map((o) => (
              <option key={o.value} value={o.value}>
                FY {o.label}
              </option>
            ))}
          </select>
          <button className="h-8 rounded-lg bg-white px-3 text-xs font-bold text-navy-900">Go</button>
        </form>
        <div className="grid grid-cols-4 gap-1.5">
          {[
            ["Income", inr(l.totals.income), "text-emerald-200"],
            ["Expense", inr(l.totals.expense), "text-rose-200"],
            ["In Bank", inr(l.totals.bank), "text-sky-200"],
            ["In Hand", inr(l.totals.cash), "text-amber-200"],
          ].map(([k, v, c]) => (
            <div key={k} className="min-w-0 rounded-lg bg-white/12 px-2 py-1.5 ring-1 ring-inset ring-white/20">
              <div className={`text-[9px] font-bold uppercase tracking-wide ${c}`}>{k}</div>
              <div className="truncate text-[11px] font-extrabold">{v}</div>
            </div>
          ))}
        </div>
      </MobileTitle>
      <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-line/50">
        {pg.items.map((r) => (
          <li key={r.id} className="flex items-center gap-3 p-3">
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold">{r.category.name}</div>
              <div className="truncate text-xs text-muted">
                {fmtDate(r.date)} · {r.refNo}
                {r.description && ` · ${r.description}`}
              </div>
            </div>
            <div className="text-right">
              <div className={`text-sm font-bold ${r.type === "INCOME" ? "text-emerald-600" : "text-rose-600"}`}>
                {r.type === "INCOME" ? "+" : "−"}
                {num(r.amount)}
              </div>
              <div className="text-[11px] text-muted">Bal {num(r.balance)}</div>
            </div>
          </li>
        ))}
        {pg.page === Math.max(1, Math.ceil(pg.total / pg.size)) && <li className="flex justify-between p-3 text-sm">
          <span className="text-muted">Opening balance · {fmtDate(l.fy.start)}</span>
          <span className="font-bold">{inr(l.totals.opening)}</span>
        </li>}
      </ul>
      <Pagination compact base={`/o/${slug}/app/ledger`} params={q} total={pg.total} page={pg.page} size={pg.size} noun="entries" />
    </>
  );
}
