import { apiOrgAdmin } from "@/lib/auth/session";
import { reportPdf } from "@/lib/report-pdf";
import { buildReport, isReportKey, reportFeature } from "@/lib/reports";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Download PDF for a report (and the Ledger / Income / Expense tabs), with the same filters as its page.
 *  Needs Reports › View, or View on the feature the report is about. ?org=<slug> must be the signed-in admin's. */
export async function GET(req: Request, ctx: RouteContext<"/api/reports/[key]">) {
  const { key } = await ctx.params;
  const url = new URL(req.url);
  const a = await apiOrgAdmin(url.searchParams.get("org"));
  if (!a) return new Response("Unauthorized", { status: 401 });
  if (!isReportKey(key)) return new Response("Unknown report", { status: 404 });
  if (!a.can("reports:view") && !a.can(`${reportFeature(key)}:view`)) return new Response("You do not have permission to download this report.", { status: 403 });

  const get = (k: string) => url.searchParams.get(k) || undefined;
  const report = await buildReport(key, a.org, get);
  const pdf = await reportPdf(a.org, report);
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${a.org.slug}-${report.filename}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
