"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/format";

export function FinanceTabs({ base }: { base: string }) {
  const path = usePathname();
  const items = [
    { href: base, label: "Summary", exact: true },
    { href: `${base}/ledger`, label: "Ledger" },
    { href: `${base}/income`, label: "Income" },
    { href: `${base}/expense`, label: "Expenses" },
  ];
  return (
    <div className="no-print mb-6 inline-flex flex-wrap gap-1 rounded-xl bg-white p-1 shadow-sm ring-1 ring-line">
      {items.map((t) => {
        const active = t.exact ? path === t.href : path.startsWith(t.href);
        return (
          <Link key={t.href} href={t.href} className={cn("rounded-lg px-4 py-1.5 text-sm font-semibold transition", active ? "bg-gradient-to-b from-brand-500 to-brand-700 text-white shadow-md shadow-brand-600/25" : "text-muted hover:bg-slate-50 hover:text-ink")}>
            {t.label}
          </Link>
        );
      })}
    </div>
  );
}
