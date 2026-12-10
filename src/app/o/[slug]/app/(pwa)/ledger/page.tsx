import { MobileTitle } from "@/components/mobile-shell";
import { sp } from "@/components/list-tools";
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
  const rows = [...l.rows].reverse();
  return (
    <>
      <MobileTitle title="Financial Ledger" back={`/o/${slug}/app/more`} />
      <form className="mb-4 flex gap-2">
        <select name="fy" defaultValue={l.fy.key} className="h-10 flex-1 rounded-xl border border-line bg-white px-3 text-sm">
          {opts.map((o) => (
            <option key={o.value} value={o.value}>
              FY {o.label}
            </option>
          ))}
        </select>
        <button className="h-10 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white">Go</button>
      </form>
      <div className="mb-4 grid grid-cols-2 gap-3">
        {[
          ["Income", inr(l.totals.income), "text-emerald-600"],
          ["Expense", inr(l.totals.expense), "text-rose-600"],
          ["In Bank", inr(l.totals.bank), "text-sky-700"],
          ["In Hand", inr(l.totals.cash), "text-amber-600"],
        ].map(([k, v, c]) => (
          <div key={k} className="rounded-2xl bg-white p-4 shadow-card ring-1 ring-line/50">
            <div className="text-xs text-muted">{k}</div>
            <div className={`text-lg font-extrabold ${c}`}>{v}</div>
          </div>
        ))}
      </div>
      <div className="mb-2 flex items-center justify-between rounded-2xl bg-navy-900 px-4 py-3 text-white">
        <span className="text-sm">Closing Balance</span>
        <span className="text-lg font-extrabold">{inr(l.totals.balance)}</span>
      </div>
      <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-line/50">
        {rows.map((r) => (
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
        <li className="flex justify-between p-3 text-sm">
          <span className="text-muted">Opening balance · {fmtDate(l.fy.start)}</span>
          <span className="font-bold">{inr(l.totals.opening)}</span>
        </li>
      </ul>
    </>
  );
}
