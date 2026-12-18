"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Landmark } from "lucide-react";
import { PageHeader } from "@/components/ui";
import { cn } from "@/lib/format";

export function FinanceTabs({ base, records = true }: { base: string; records?: boolean }) {
  const path = usePathname();
  const items = [
    { href: base, label: "Summary", exact: true },
    { href: `${base}/ledger`, label: "Ledger" },
    { href: `${base}/income`, label: "Income" },
    { href: `${base}/expense`, label: "Expenses" },
  ].filter((t) => records || t.exact);
  return (
    <div className="seg no-print inline-flex max-w-full gap-1 overflow-x-auto rounded-xl bg-white p-1 shadow-sm ring-1 ring-line">
      {items.map((t) => {
        const active = t.exact ? path === t.href : path.startsWith(t.href);
        return (
          <Link key={t.href} href={t.href} data-active={active} className={cn("shrink-0 whitespace-nowrap rounded-lg px-3 py-1 text-[13px] font-semibold transition", active ? "bg-gradient-to-b from-brand-500 to-brand-700 text-white shadow-md shadow-brand-600/25" : "text-muted hover:bg-slate-50 hover:text-ink")}>
            {t.label}
          </Link>
        );
      })}
    </div>
  );
}

/** Finance hero (title + tabs). Hidden on add/edit forms, which render their own header. */
export function FinanceHeader({ base, records }: { base: string; records: boolean }) {
  const path = usePathname();
  if (/\/(new|edit)$/.test(path)) return null;
  return (
    <PageHeader title="Finance Management" subtitle="Financial ledger, income and expense records." icon={Landmark}>
      <FinanceTabs base={base} records={records} />
    </PageHeader>
  );
}
