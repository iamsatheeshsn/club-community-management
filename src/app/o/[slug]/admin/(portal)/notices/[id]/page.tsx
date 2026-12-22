import { notFound } from "next/navigation";
import { Download, FileText, Pencil } from "lucide-react";
import { Card, LinkButton, PageHeader, StatusPill } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { audienceLabel, audienceOptions } from "@/lib/audience";
import { db } from "@/lib/db";
import { ACTIVE } from "@/lib/deactivate";
import { fmtDate } from "@/lib/format";

export default async function NoticeViewPage({ params }: PageProps<"/o/[slug]/admin/notices/[id]">) {
  const { slug, id } = await params;
  const { org, can } = await requireOrgAdmin(slug, "notices");
  const n = await db.notice.findFirst({ where: { id: Number(id) || 0, orgId: org.id }, include: { attachments: { where: ACTIVE } } });
  if (!n) notFound();
  const files = await db.fileAsset.findMany({ where: { id: { in: n.attachments.map((a) => a.fileId) } } });
  const audiences = await audienceOptions(org.id);
  return (
    <>
      <PageHeader
        title="Notice"
        back={{ href: `/o/${slug}/admin/notices`, label: "Notices & Announcements" }}
        actions={can("notices:edit") && <LinkButton href={`/o/${slug}/admin/notices/${n.id}/edit`}><Pencil className="h-4 w-4" /> Edit</LinkButton>}
      />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card className="p-5">
          <div className="flex flex-wrap items-start justify-between gap-3 border-l-4 border-brand-600 pl-4">
            <h2 className="text-xl font-bold">{n.title}</h2>
            <div className="flex gap-2">
              <StatusPill status={n.priority} />
              <StatusPill status={n.status} />
            </div>
          </div>
          <div className="prose-notice mt-4 border-t border-line pt-4 text-sm leading-relaxed" dangerouslySetInnerHTML={{ __html: n.bodyHtml }} />
        </Card>
        <div className="space-y-4">
          <Card className="p-4">
            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">Details</p>
            <dl className="space-y-2 text-sm">
              {(
                [
                  ["Notice date", fmtDate(n.noticeDate)],
                  ["Published", fmtDate(n.publishDate)],
                  ["Valid", `${fmtDate(n.validFrom)} – ${fmtDate(n.validTo)}`],
                  ["Publish to", audienceLabel(audiences, n.audienceType, n.audienceRefId)],
                ] as const
              ).map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3 border-b border-line/70 pb-2 last:border-0 last:pb-0">
                  <dt className="text-muted">{k}</dt>
                  <dd className="text-right font-semibold text-ink">{v}</dd>
                </div>
              ))}
            </dl>
          </Card>
          <Card className="p-4">
            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">Attachments ({files.length})</p>
            {files.length === 0 && <p className="text-sm text-muted">No attachments.</p>}
            <div className="space-y-1.5">
              {files.map((f) => (
                <a key={f.id} href={`/api/files/${f.id}?download=1`} className="flex items-center justify-between gap-2 rounded-xl bg-brand-50/60 px-3 py-2 text-sm hover:bg-brand-50">
                  <span className="flex min-w-0 items-center gap-2"><FileText className="h-4 w-4 shrink-0 text-rose-500" /> <span className="truncate">{f.originalName}</span> <span className="shrink-0 text-xs text-muted">({Math.ceil(f.size / 1024)} KB)</span></span>
                  <Download className="h-4 w-4 shrink-0 text-brand-600" />
                </a>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
