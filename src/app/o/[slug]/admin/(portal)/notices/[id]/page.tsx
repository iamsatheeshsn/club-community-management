import { notFound } from "next/navigation";
import { Download, FileText, Pencil } from "lucide-react";
import { Card, LinkButton, PageHeader, StatusPill } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { audienceLabel, audienceOptions } from "@/lib/audience";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";

export default async function NoticeViewPage({ params }: PageProps<"/o/[slug]/admin/notices/[id]">) {
  const { slug, id } = await params;
  const { org, can } = await requireOrgAdmin(slug);
  const n = await db.notice.findFirst({ where: { id: Number(id) || 0, orgId: org.id }, include: { attachments: true } });
  if (!n) notFound();
  const files = await db.fileAsset.findMany({ where: { id: { in: n.attachments.map((a) => a.fileId) } } });
  const audiences = await audienceOptions(org.id);
  return (
    <>
      <PageHeader
        title="Notice"
        back={{ href: `/o/${slug}/admin/notices`, label: "Notices & Announcements" }}
        actions={can("notices:write") && <LinkButton href={`/o/${slug}/admin/notices/${n.id}/edit`}><Pencil className="h-4 w-4" /> Edit</LinkButton>}
      />
      <Card className="max-w-3xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-l-4 border-brand-600 pl-4">
          <h2 className="text-xl font-bold">{n.title}</h2>
          <div className="flex gap-2">
            <StatusPill status={n.priority} />
            <StatusPill status={n.status} />
          </div>
        </div>
        <div className="mt-4 grid gap-2 text-sm text-muted sm:grid-cols-2">
          <p>Notice date: <b className="text-ink">{fmtDate(n.noticeDate)}</b></p>
          <p>Published: <b className="text-ink">{fmtDate(n.publishDate)}</b></p>
          <p>Valid: <b className="text-ink">{fmtDate(n.validFrom)} – {fmtDate(n.validTo)}</b></p>
          <p>Publish to: <b className="text-ink">{audienceLabel(audiences, n.audienceType, n.audienceRefId)}</b></p>
        </div>
        <div className="prose-notice mt-6 border-t border-line pt-5 text-sm leading-relaxed" dangerouslySetInnerHTML={{ __html: n.bodyHtml }} />
        {files.length > 0 && (
          <div className="mt-6 rounded-2xl bg-brand-50/60 p-4">
            <p className="mb-2 text-sm font-bold">Attachments ({files.length})</p>
            {files.map((f) => (
              <a key={f.id} href={`/api/files/${f.id}?download=1`} className="flex items-center justify-between rounded-xl bg-white px-3 py-2 text-sm hover:bg-slate-50">
                <span className="flex items-center gap-2"><FileText className="h-4 w-4 text-rose-500" /> {f.originalName} <span className="text-xs text-muted">({Math.ceil(f.size / 1024)} KB)</span></span>
                <Download className="h-4 w-4 text-brand-600" />
              </a>
            ))}
          </div>
        )}
      </Card>
    </>
  );
}
