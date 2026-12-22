// "Show deactivated" lists: records are deactivated instead of deleted and can be brought back from here.
import Link from "next/link";
import { ArchiveRestore, ArrowLeft, EyeOff, RotateCcw } from "lucide-react";
import { InlineAction } from "@/components/form";
import { Pill } from "@/components/ui";
import { fmtDate } from "@/lib/format";
import { cn } from "@/lib/format";
import { reactivateRecord, type ReactivateKind } from "@/server/reactivate";

type SP = Record<string, string | string[] | undefined>;

/** True when the list should show its deactivated records (?deactivated=1). */
export function showingDeactivated(params: SP) {
  return params.deactivated === "1";
}

/** Same list URL with the "show deactivated" switch flipped (other filters are dropped). */
export function deactivatedHref(base: string, on: boolean, keep: Record<string, string | undefined> = {}) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(keep)) if (v) q.set(k, v);
  if (on) q.set("deactivated", "1");
  const s = q.toString();
  return s ? `${base}?${s}` : base;
}

/** Link that switches a list between its active and deactivated records. */
export function DeactivatedToggle({ base, showing, count, keep, className }: { base: string; showing: boolean; count?: number; keep?: Record<string, string | undefined>; className?: string }) {
  if (!showing && count === 0) return null;
  return (
    <Link
      href={deactivatedHref(base, !showing, keep)}
      className={cn(
        "inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-[13px] font-semibold transition",
        showing ? "border-brand-200 bg-brand-50 text-brand-700 hover:bg-brand-100" : "border-line bg-white text-muted hover:bg-slate-50 hover:text-ink",
        className,
      )}
    >
      {showing ? <ArrowLeft className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
      {showing ? "Back to active" : "Show deactivated"}
      {!showing && count !== undefined && <span className="rounded-full bg-slate-100 px-1.5 text-[11px] text-slate-600">{count}</span>}
    </Link>
  );
}

/** Banner above a list that is showing deactivated records. */
export function DeactivatedBanner({ what, base, keep }: { what: string; base: string; keep?: Record<string, string | undefined> }) {
  return (
    <div className="mx-4 mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">
      <ArchiveRestore className="h-4 w-4 shrink-0" />
      <span className="min-w-0 flex-1">
        Showing deactivated {what}. They are kept but left out of lists, totals and reports until you reactivate them.
      </span>
      <Link href={deactivatedHref(base, false, keep)} className="font-semibold underline-offset-2 hover:underline">
        Back to active
      </Link>
    </div>
  );
}

export function DeactivatedTag({ at }: { at: Date | null | undefined }) {
  return <Pill tone="slate">Deactivated{at ? ` ${fmtDate(at)}` : ""}</Pill>;
}

/** Reactivates one record. `kind` picks the record type (and the permission checked on the server). */
export function ReactivateButton({ slug, kind, id, compact }: { slug: string; kind: ReactivateKind; id: number; compact?: boolean }) {
  return (
    <InlineAction
      action={reactivateRecord.bind(null, slug)}
      hidden={{ kind, id }}
      btn={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200 transition hover:bg-emerald-50",
        compact ? "h-7 px-2 text-xs" : "h-8 px-2.5 text-[13px]",
      )}
      title="Reactivate"
    >
      <RotateCcw className="h-3.5 w-3.5" /> Reactivate
    </InlineAction>
  );
}
