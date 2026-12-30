import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, RotateCw, Search } from "lucide-react";
import { cn } from "@/lib/format";

export type SP = Record<string, string | string[] | undefined>;

export function sp(params: SP, key: string): string | undefined {
  const v = params[key];
  return Array.isArray(v) ? v[0] : v || undefined;
}

export function pageOf(params: SP, size = 10, param = "page") {
  const page = Math.max(1, Number(sp(params, param)) || 1);
  return { page, size, skip: (page - 1) * size, take: size, param };
}

/** Paginate an array that is already loaded (keeps list pages consistent). */
export function paginate<T>(rows: T[], params: SP, size = 10, param = "page") {
  const total = rows.length;
  const pages = Math.max(1, Math.ceil(total / size));
  const page = Math.min(pages, Math.max(1, Number(sp(params, param)) || 1));
  return { items: rows.slice((page - 1) * size, page * size), total, page, size, param };
}

function hrefWith(base: string, params: SP, patch: Record<string, string | number | undefined>) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    const val = Array.isArray(v) ? v[0] : v;
    if (val) q.set(k, val);
  }
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined || v === "") q.delete(k);
    else q.set(k, String(v));
  }
  const s = q.toString();
  return s ? `${base}?${s}` : base;
}

export function Pagination({
  base,
  params,
  total,
  page,
  size,
  noun = "records",
  param = "page",
  compact,
}: {
  base: string;
  params: SP;
  total: number;
  page: number;
  size: number;
  noun?: string;
  param?: string;
  /** Mobile style: "‹ 2 / 5 ›" with no number strip. */
  compact?: boolean;
}) {
  const pages = Math.max(1, Math.ceil(total / size));
  const from = total === 0 ? 0 : (page - 1) * size + 1;
  const to = Math.min(total, page * size);
  const nums: (number | "…")[] = [];
  for (let i = 1; i <= pages; i++) {
    if (i === 1 || i === pages || Math.abs(i - page) <= 1) nums.push(i);
    else if (nums[nums.length - 1] !== "…") nums.push("…");
  }
  const cell = "flex h-7 min-w-7 items-center justify-center rounded-lg border border-line bg-white px-2 text-xs font-semibold text-ink hover:bg-brand-50";
  const go = (p: number) => hrefWith(base, params, { [param]: p === 1 ? undefined : p });
  if (compact) {
    if (pages <= 1) return total > 0 ? <p className="py-2 text-center text-[11px] text-muted">{total} {noun}</p> : null;
    const btn = "flex h-8 items-center gap-1 rounded-xl bg-white px-3 text-xs font-semibold text-ink shadow-card ring-1 ring-line/60 active:scale-95";
    return (
      <div className="flex items-center justify-between gap-2 py-3">
        <Link scroll={false} className={cn(btn, page === 1 && "pointer-events-none opacity-40")} href={go(page - 1)} aria-label="Previous">
          <ChevronLeft className="h-3.5 w-3.5" /> Prev
        </Link>
        <span className="text-[11px] font-semibold text-muted">
          Page {page} of {pages} · {total} {noun}
        </span>
        <Link scroll={false} className={cn(btn, page === pages && "pointer-events-none opacity-40")} href={go(page + 1)} aria-label="Next">
          Next <ChevronRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs text-muted">
      <span>
        Showing {from} – {to} of {total} {noun}
      </span>
      {pages > 1 && (
        <div className="flex items-center gap-1.5">
          <Link className={cn(cell, page === 1 && "pointer-events-none opacity-40")} href={go(1)} aria-label="First">
            <ChevronsLeft className="h-3.5 w-3.5" />
          </Link>
          <Link className={cn(cell, page === 1 && "pointer-events-none opacity-40")} href={go(page - 1)} aria-label="Previous">
            <ChevronLeft className="h-3.5 w-3.5" />
          </Link>
          {nums.map((n, i) =>
            n === "…" ? (
              <span key={`e${i}`} className="px-1">
                …
              </span>
            ) : (
              <Link key={n} href={go(n)} className={cn(cell, n === page && "border-transparent bg-linear-to-b from-brand-500 to-brand-700 text-white shadow-md shadow-brand-600/25 hover:bg-brand-600")}>
                {n}
              </Link>
            ),
          )}
          <Link className={cn(cell, page === pages && "pointer-events-none opacity-40")} href={go(page + 1)} aria-label="Next">
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
          <Link className={cn(cell, page === pages && "pointer-events-none opacity-40")} href={go(pages)} aria-label="Last">
            <ChevronsRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}
    </div>
  );
}

/** GET filter bar: children are named inputs/selects; submits to the same URL. */
export function FilterBar({ base, children, q, qPlaceholder = "Search…", extra }: { base: string; children?: ReactNode; q?: string; qPlaceholder?: string; extra?: ReactNode }) {
  return (
    <form action={base} method="get" className="no-print flex flex-wrap items-end gap-2.5 px-4 pt-4">
      {q !== undefined && (
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input name="q" defaultValue={q} placeholder={qPlaceholder} className="h-9 w-full rounded-xl border border-line bg-white pl-10 pr-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100" />
        </div>
      )}
      {children}
      <button className="h-9 rounded-xl bg-brand-50 px-3.5 text-sm font-semibold text-brand-700 hover:bg-brand-100">Apply</button>
      <Link href={base} className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-white text-muted hover:bg-slate-50" title="Reset filters">
        <RotateCw className="h-4 w-4" />
      </Link>
      {extra}
    </form>
  );
}

export function FilterSelect({ name, label, value, options }: { name: string; label: string; value?: string; options: { value: string; label: string }[] }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[11px] font-semibold text-muted">{label}</span>
      <select name={name} defaultValue={value ?? ""} className="h-9 min-w-[140px] rounded-xl border border-line bg-white px-3 text-sm focus:border-brand-500 focus:outline-none">
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function FilterDate({ name, label, value }: { name: string; label: string; value?: string }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[11px] font-semibold text-muted">{label}</span>
      <input type="date" name={name} defaultValue={value} className="h-9 rounded-xl border border-line bg-white px-3 text-sm focus:border-brand-500 focus:outline-none" />
    </label>
  );
}

export function Tabs({ items }: { items: { href: string; label: string; active: boolean; count?: number }[] }) {
  return (
    <div className="seg thin-scroll inline-flex max-w-full gap-1 overflow-x-auto rounded-xl bg-white p-1 shadow-sm ring-1 ring-line">
      {items.map((t) => (
        <Link key={t.href} href={t.href} data-active={t.active} className={cn("shrink-0 whitespace-nowrap rounded-lg px-3 py-1 text-[13px] font-semibold transition", t.active ? "bg-linear-to-b from-brand-500 to-brand-700 text-white shadow-md shadow-brand-600/25" : "text-muted hover:bg-slate-50 hover:text-ink")}>
          {t.label}
          {t.count !== undefined && <span className="ml-1.5 text-xs opacity-70">({t.count})</span>}
        </Link>
      ))}
    </div>
  );
}
