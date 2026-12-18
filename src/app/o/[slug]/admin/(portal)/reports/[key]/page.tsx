import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight, Download, FileText } from "lucide-react";
import { FilterBar, FilterSelect, sp } from "@/components/list-tools";
import { PeriodFields } from "@/components/period-fields";
import { Card, CardHeader, Notice, PageHeader, Pill, Table, Td, Th, buttonClass, type PillTone } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { cn } from "@/lib/format";
import { REPORTS, buildReport, type Cell, type Row, type Tone } from "@/lib/reports";

const TEXT: Record<Tone, string> = {
  green: "text-emerald-700",
  red: "text-rose-600",
  amber: "text-amber-700",
  brand: "text-brand-700",
  violet: "text-violet-700",
  sky: "text-sky-700",
  muted: "text-muted",
  ink: "text-ink",
};
const TILE: Record<Tone, string> = {
  green: "from-emerald-50 to-white text-emerald-700 ring-emerald-100",
  red: "from-rose-50 to-white text-rose-600 ring-rose-100",
  amber: "from-amber-50 to-white text-amber-700 ring-amber-100",
  brand: "from-brand-50 to-white text-brand-700 ring-brand-100",
  violet: "from-violet-50 to-white text-violet-700 ring-violet-100",
  sky: "from-sky-50 to-white text-sky-700 ring-sky-100",
  muted: "from-slate-50 to-white text-slate-600 ring-slate-100",
  ink: "from-slate-50 to-white text-ink ring-slate-100",
};
const ROW_BG: Partial<Record<Tone, string>> = { green: "bg-emerald-50/60", red: "bg-rose-50/60", muted: "bg-slate-50", brand: "bg-brand-50/60" };
const PILL: Partial<Record<Tone, PillTone>> = { green: "green", red: "red", amber: "amber", brand: "blue", violet: "violet" };
const ALIGN = { left: "", right: "text-right", center: "text-center" };

export async function generateMetadata({ params }: PageProps<"/o/[slug]/admin/reports/[key]">) {
  const { key } = await params;
  return { title: REPORTS.find((r) => r.key === key)?.title ?? "Report" };
}

function CellView({ c, align, strong }: { c: Cell; align: "left" | "right" | "center"; strong?: boolean }) {
  const v = typeof c === "object" ? c : { text: String(c) };
  return (
    <>
      {v.pill ? (
        <Pill tone={PILL[v.pill] ?? "slate"}>{v.text}</Pill>
      ) : (
        <span className={cn((v.bold || strong) && "font-semibold", v.tone ? TEXT[v.tone] : v.sub && "text-ink", "tabular-nums")}>{v.text}</span>
      )}
      {v.sub && <span className={cn("block text-xs", v.pill ? "mt-0.5 font-semibold text-amber-700" : "text-muted", align === "right" && "text-right")}>{v.sub}</span>}
    </>
  );
}

/** One report on its own page: report-specific filters, summary tiles, the full tables and a PDF of exactly this. */
export default async function ReportPage({ params, searchParams }: PageProps<"/o/[slug]/admin/reports/[key]">) {
  const { slug, key } = await params;
  const q = await searchParams;
  const meta = REPORTS.find((r) => r.key === key);
  if (!meta) notFound();
  const { org } = await requireOrgAdmin(slug, "reports");
  const r = await buildReport(meta.key, org, (k) => sp(q, k));
  const admin = `/o/${slug}/admin`;
  const base = `${admin}/reports/${meta.key}`;

  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) {
    const val = Array.isArray(v) ? v[0] : v;
    if (val && !["page"].includes(k)) qs.set(k, val);
  }
  const pdfQs = new URLSearchParams({ org: slug, ...Object.fromEntries(qs) });
  const search = r.controls.find((c) => c.kind === "search");

  return (
    <>
      <PageHeader
        title={r.title}
        subtitle={meta.hint}
        back={{ href: `${admin}/reports`, label: "Reports" }}
        actions={
          <>
            {r.links
              ?.filter((l) => l.download)
              .map((l) => (
                <a key={l.href} href={l.href} className="inline-flex h-9 items-center gap-2 rounded-xl bg-white/15 px-3.5 text-sm font-semibold text-white ring-1 ring-inset ring-white/25 transition hover:bg-white/25">
                  <FileText className="h-4 w-4" /> {l.label}
                </a>
              ))}
            <a href={`/api/reports/${meta.key}?${pdfQs}`} className="inline-flex h-9 items-center gap-2 rounded-xl bg-white px-3.5 text-sm font-bold text-brand-700 shadow-sm transition hover:bg-brand-50">
              <Download className="h-4 w-4" /> Download PDF
            </a>
          </>
        }
      />

      <Card className="no-print mb-4 pb-4">
        <FilterBar base={base} q={search?.kind === "search" ? search.value : undefined} qPlaceholder={search?.kind === "search" ? search.placeholder : undefined}>
          {r.controls.map((c, i) =>
            c.kind === "period" ? (
              <PeriodFields key={i} fy={c.fy} fyOptions={c.fyOptions} from={c.from} to={c.to} />
            ) : c.kind === "select" ? (
              <FilterSelect key={c.name} name={c.name} label={c.label} value={c.value} options={c.options} />
            ) : null,
          )}
        </FilterBar>
      </Card>

      {r.error && (
        <div className="mb-4">
          <Notice tone="red">{r.error}</Notice>
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-navy-900">{r.scope}</h2>
          {r.filters.length > 0 && <p className="text-xs text-muted">Filtered by: {r.filters.join(" · ")}</p>}
        </div>
        {r.links
          ?.filter((l) => !l.download)
          .map((l) => (
            <Link key={l.href} href={`${admin}/${l.href}`} className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline">
              {l.label} <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          ))}
      </div>

      {r.tiles.length > 0 && (
        <div className={cn("mb-4 grid gap-3", r.tiles.length >= 4 ? "grid-cols-2 xl:grid-cols-4" : "grid-cols-1 sm:grid-cols-3")}>
          {r.tiles.map((t) => (
            <div key={t.label} className={cn("rounded-2xl bg-gradient-to-br p-4 ring-1", TILE[t.tone])}>
              <div className="text-xl font-extrabold tabular-nums">{t.value}</div>
              <div className="mt-0.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
                {t.label}
                {t.sub && <span className="normal-case tracking-normal"> · {t.sub}</span>}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="space-y-4">
        {r.sections.map((s, si) => (
          <Card key={si}>
            {s.title && <CardHeader title={s.title} />}
            <div className="p-4">
              <Table>
                <thead>
                  <tr>
                    {s.columns.map((c) => (
                      <Th key={c.title} className={ALIGN[c.align ?? "left"]}>
                        {c.title}
                      </Th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {s.rows.map((row: Row, ri) => {
                    const { cells, tone } = Array.isArray(row) ? { cells: row, tone: undefined } : row;
                    return (
                      <tr key={ri} className={cn(tone ? ROW_BG[tone] : "hover:bg-slate-50/60")}>
                        {cells.map((c, ci) => (
                          <Td key={ci} className={ALIGN[s.columns[ci]?.align ?? "left"]}>
                            <CellView c={c} align={s.columns[ci]?.align ?? "left"} />
                          </Td>
                        ))}
                      </tr>
                    );
                  })}
                  {s.rows.length === 0 && (
                    <tr>
                      <Td colSpan={s.columns.length} className="py-10 text-center text-muted">
                        {s.empty}
                      </Td>
                    </tr>
                  )}
                </tbody>
                {s.total && s.rows.length > 0 && (
                  <tfoot>
                    <tr className="bg-brand-50/70 font-bold">
                      {s.total.map((c, ci) => (
                        <Td key={ci} className={ALIGN[s.columns[ci]?.align ?? "left"]}>
                          <CellView c={c} align={s.columns[ci]?.align ?? "left"} strong />
                        </Td>
                      ))}
                    </tr>
                  </tfoot>
                )}
              </Table>
            </div>
          </Card>
        ))}
      </div>
      <p className="mt-4 text-center text-xs text-muted">
        The PDF shows exactly these filters.{" "}
        <a href={`/api/reports/${meta.key}?${pdfQs}`} className={cn(buttonClass("ghost", "sm"), "inline-flex")}>
          <Download className="h-3.5 w-3.5" /> Download PDF
        </a>
      </p>
    </>
  );
}
