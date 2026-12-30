"use client";

import { useState } from "react";

/**
 * Financial Year (only when fyOptions is given) + From Date + To Date for a GET filter bar. From / To narrow the period (and win over the year);
 * picking another year clears them. The browser blocks a From later than To (min / max), and the server checks
 * it again (periodFrom in src/lib/finance-data.ts).
 */
export function PeriodFields({ fy, fyOptions, from, to }: { fy?: string; fyOptions?: { value: string; label: string }[]; from?: string; to?: string }) {
  const [f, setF] = useState(from ?? "");
  const [t, setT] = useState(to ?? "");
  const cls = "h-9 rounded-xl border border-line bg-white px-3 text-sm focus:border-brand-500 focus:outline-none invalid:border-rose-400";
  return (
    <>
      {fyOptions && (
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold text-muted">Financial Year</span>
          <select
            name="fy"
            defaultValue={fy ?? ""}
            onChange={() => {
              setF("");
              setT("");
            }}
            className="h-9 min-w-[140px] rounded-xl border border-line bg-white px-3 text-sm focus:border-brand-500 focus:outline-none"
          >
            {fyOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="flex flex-col gap-1">
        <span className="text-[11px] font-semibold text-muted">From Date</span>
        <input type="date" name="from" value={f} max={t || undefined} onChange={(e) => setF(e.target.value)} className={cls} title={t ? "Must not be later than To Date" : undefined} />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-[11px] font-semibold text-muted">To Date</span>
        <input type="date" name="to" value={t} min={f || undefined} onChange={(e) => setT(e.target.value)} className={cls} title={f ? "Must not be earlier than From Date" : undefined} />
      </label>
    </>
  );
}
