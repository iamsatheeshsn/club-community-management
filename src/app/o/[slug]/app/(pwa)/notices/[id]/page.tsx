import { notFound } from "next/navigation";
import { Download, FileText } from "lucide-react";
import { MobileTitle } from "@/components/mobile-shell";
import { StatusPill } from "@/components/ui";
import { requireMember } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { ACTIVE } from "@/lib/deactivate";
import { fmtDate } from "@/lib/format";
import { noticeWhere } from "@/lib/member-data";
import { cleanHtml } from "@/lib/sanitize";
import { fileUrl } from "@/lib/storage";

export const metadata = { title: "Notice" };

export default async function MemberNotice({ params }: PageProps<"/o/[slug]/app/notices/[id]">) {
  const { slug, id } = await params;
  const { org, member } = await requireMember(slug);
  const n = await db.notice.findFirst({ where: { ...(await noticeWhere(org.id, member)), id: Number(id) || 0 }, include: { attachments: { where: ACTIVE } } });
  if (!n) notFound();
  const files = await db.fileAsset.findMany({ where: { id: { in: n.attachments.map((a) => a.fileId) } } });
  return (
    <>
      <MobileTitle title="Notice" back={`/o/${slug}/app/notices`} />
      <article className="rounded-3xl bg-white p-4 shadow-card ring-1 ring-line/50">
        <div className="mb-2 flex items-center gap-2">
          <StatusPill status={n.priority} label={`${n.priority === "HIGH" ? "High" : n.priority === "MEDIUM" ? "Medium" : "Low"} priority`} />
          <span className="text-xs text-muted">{fmtDate(n.noticeDate, "long")}</span>
        </div>
        <h2 className="text-xl font-bold leading-snug text-navy-900">{n.title}</h2>
        <div className="prose-notice mt-4 text-sm leading-relaxed text-ink" dangerouslySetInnerHTML={{ __html: cleanHtml(n.bodyHtml) }} />
        <p className="mt-4 text-xs text-muted">Valid till {fmtDate(n.validTo)}</p>
      </article>
      {files.length > 0 && (
        <div className="mt-4 space-y-2">
          <h3 className="text-sm font-bold text-navy-900">Attachments</h3>
          {files.map((f) => (
            <a key={f.id} href={`${fileUrl(f.id)}?download=1`} className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-card ring-1 ring-line/50">
              <FileText className="h-5 w-5 shrink-0 text-brand-600" />
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{f.originalName}</span>
              <Download className="h-4 w-4 text-muted" />
            </a>
          ))}
        </div>
      )}
    </>
  );
}
