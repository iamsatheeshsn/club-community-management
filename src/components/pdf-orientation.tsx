import { ChevronDown, FileText, RectangleHorizontal, RectangleVertical } from "lucide-react";

/** "Export PDF" with a choice of page orientation (Landscape first: the member table has room for every column). */
export function PdfOrientationMenu({ href, label = "Export PDF" }: { href: string; label?: string }) {
  const join = href.includes("?") ? "&" : "?";
  const opts = [
    { value: "landscape", label: "Landscape", hint: "Horizontal · recommended", icon: RectangleHorizontal },
    { value: "portrait", label: "Portrait", hint: "Vertical", icon: RectangleVertical },
  ];
  return (
    <details className="group relative">
      <summary className="flex h-9 cursor-pointer list-none items-center gap-2 rounded-xl border border-line bg-white px-3 text-sm font-semibold text-ink hover:bg-slate-50 [&::-webkit-details-marker]:hidden" title="Download the filtered member list as a PDF, with photos">
        <FileText className="h-4 w-4 text-rose-600" /> {label}
        <ChevronDown className="h-3.5 w-3.5 text-muted transition group-open:rotate-180" />
      </summary>
      <div className="animate-pop absolute right-0 z-30 mt-1 w-56 overflow-hidden rounded-xl bg-white p-1 shadow-xl ring-1 ring-black/10">
        <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-muted">Page orientation</p>
        {opts.map((o) => (
          <a key={o.value} href={`${href}${join}orientation=${o.value}`} className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-brand-50">
            <o.icon className="h-5 w-5 text-brand-600" />
            <span>
              <span className="block font-semibold">{o.label}</span>
              <span className="block text-xs text-muted">{o.hint}</span>
            </span>
          </a>
        ))}
      </div>
    </details>
  );
}
