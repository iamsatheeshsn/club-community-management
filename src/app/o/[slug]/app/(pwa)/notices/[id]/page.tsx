import { notFound } from "next/navigation";
import { Download, FileText } from "lucide-react";
import { MobileTitle } from "@/components/mobile-shell";
import { StatusPill } from "@/components/ui";
import { requireMember } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { ACTIVE } from "@/lib/deactivate";
import { fmtDate } from "@/lib/format";
import { thumbUrl } from "@/lib/image-rules";
import { noticeWhere } from "@/lib/member-data";
import { markViewed } from "@/lib/new-content";
import { cleanHtml } from "@/lib/sanitize";
import { fileUrl } from "@/lib/storage";

export const metadata = { title: "Notice" };

export default async function MemberNotice({ params }: PageProps<"/o/[slug]/app/notices/[id]">) {
  const { slug, id } = await params;
  const { org, member } = await requireMember(slug);
  const n = await db.notice.findFirst({ where: { ...(await noticeWhere(org.id, member)), id: Number(id) || 0 }, include: { attachments: { where: ACTIVE, orderBy: { id: "asc" } } } });
  if (!n) notFound();
  await markViewed(member.id, "notice", n.id);
  const assets = await db.fileAsset.findMany({ where: { id: { in: n.attachments.map((a) => a.fileId) } }, orderBy: { id: "asc" } });
  // pictures are part of the notice; other files are listed below it to open
  const images = assets.filter((f) => f.mime.startsWith("image/"));
  const files = assets.filter((f) => !f.mime.startsWith("image/"));
  return (
    <>
      <MobileTitle title="Notice" back={`/o/${slug}/app/notices`} />
      <article className="rounded-3xl bg-white p-4 shadow-card ring-1 ring-line/50">
        <div className="mb-2 flex items-center gap-2">
          <StatusPill status={n.priority} label={`${n.priority === "HIGH" ? "High" : n.priority === "MEDIUM" ? "Medium" : "Low"} priority`} />
          <span className="text-xs text-muted">{fmtDate(n.publishDate, "long")}</span>
        </div>
        <h2 className="text-xl font-bold leading-snug text-navy-900 [overflow-wrap:anywhere]">{n.title}</h2>
        <div className="prose-notice mt-4 text-sm leading-relaxed text-ink [overflow-wrap:anywhere]" dangerouslySetInnerHTML={{ __html: cleanHtml(n.bodyHtml) }} />
        {images.length > 0 && (
          <div className="mt-4 space-y-3">
            {images.map((f) => (
              <a key={f.id} href={fileUrl(f.id)!} target="_blank" rel="noreferrer" aria-label={`Open picture ${f.originalName}`} className="block overflow-hidden rounded-2xl bg-slate-100 ring-1 ring-line/60">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={thumbUrl(fileUrl(f.id)!, 560, "width")} alt={f.originalName} loading="lazy" className="mx-auto h-auto max-w-full" />
              </a>
            ))}
          </div>
        )}
        <p className="mt-4 text-xs text-muted">Valid till {fmtDate(n.validTo)}</p>
      </article>
      {files.length > 0 && (
        <div className="mt-4 space-y-2">
          <h3 className="text-sm font-bold text-navy-900">Attachments</h3>
          {files.map((f) => (
            <a key={f.id} href={`${fileUrl(f.id)}?download=1`} className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-card ring-1 ring-line/50">
              <FileText className="h-5 w-5 shrink-0 text-brand-600" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{f.originalName}</span>
                <span className="block text-[11px] uppercase text-muted">
                  {f.originalName.split(".").pop()} · {f.size < 1024 * 1024 ? `${Math.max(1, Math.round(f.size / 1024))} KB` : `${(f.size / 1024 / 1024).toFixed(1)} MB`}
                </span>
              </span>
              <Download className="h-4 w-4 text-muted" />
            </a>
          ))}
        </div>
      )}
    </>
  );
}
