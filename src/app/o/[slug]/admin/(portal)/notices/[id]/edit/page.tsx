import { notFound } from "next/navigation";
import { FileText } from "lucide-react";
import { DeactivatedTag, ReactivateButton } from "@/components/deactivated";
import { Card, PageHeader } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { audienceOptions } from "@/lib/audience";
import { db } from "@/lib/db";
import { ACTIVE, ONLY_DEACTIVATED } from "@/lib/deactivate";
import { dateInput } from "@/lib/format";
import { removeNoticeAttachment, saveNotice } from "@/server/notices";
import { NoticeForm } from "../../notice-form";

export const metadata = { title: "Edit Notice" };

export default async function EditNoticePage({ params }: PageProps<"/o/[slug]/admin/notices/[id]/edit">) {
  const { slug, id } = await params;
  const { org } = await requireOrgAdmin(slug, "notices:edit", "page");
  const n = await db.notice.findFirst({ where: { id: Number(id) || 0, orgId: org.id }, include: { attachments: { where: ACTIVE } } });
  if (!n) notFound();
  const offAttachments = await db.noticeAttachment.findMany({ where: { noticeId: n.id, ...ONLY_DEACTIVATED }, orderBy: { deactivatedAt: "desc" } });
  const files = await db.fileAsset.findMany({ where: { id: { in: [...n.attachments, ...offAttachments].map((a) => a.fileId) } } });
  return (
    <>
      <PageHeader title="Edit Notice" subtitle={n.title} back={{ href: `/o/${slug}/admin/notices`, label: "Notices & Announcements" }} />
      <NoticeForm
        action={saveNotice.bind(null, slug, n.id)}
        audiences={await audienceOptions(org.id)}
        cancelHref={`/o/${slug}/admin/notices`}
        removeAttachment={removeNoticeAttachment.bind(null, slug)}
        attachments={n.attachments.map((a) => ({ id: a.id, name: files.find((f) => f.id === a.fileId)?.originalName ?? "file", url: `/api/files/${a.fileId}` }))}
        values={{
          title: n.title,
          bodyHtml: n.bodyHtml,
          priority: n.priority,
          noticeDate: dateInput(n.noticeDate),
          publishDate: dateInput(n.publishDate),
          validFrom: dateInput(n.validFrom),
          validTo: dateInput(n.validTo),
          audience: n.audienceType === "ALL" ? "ALL" : `${n.audienceType}:${n.audienceRefId}`,
        }}
      />
      {offAttachments.length > 0 && (
        <Card className="mt-4 p-4">
          <p className="mb-1 text-sm font-bold">Deactivated Attachments</p>
          <p className="mb-3 text-xs text-muted">Hidden from members. Reactivate one to show it with the notice again.</p>
          <ul className="space-y-2">
            {offAttachments.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm">
                <a href={`/api/files/${a.fileId}`} target="_blank" className="flex min-w-0 items-center gap-2 font-medium text-muted hover:underline">
                  <FileText className="h-4 w-4 shrink-0" /> <span className="truncate">{files.find((f) => f.id === a.fileId)?.originalName ?? "file"}</span>
                </a>
                <span className="flex items-center gap-2">
                  <DeactivatedTag at={a.deactivatedAt} />
                  <ReactivateButton slug={slug} kind="noticeAttachment" id={a.id} compact />
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
