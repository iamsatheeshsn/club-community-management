import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { audienceOptions } from "@/lib/audience";
import { db } from "@/lib/db";
import { dateInput } from "@/lib/format";
import { removeNoticeAttachment, saveNotice } from "@/server/notices";
import { NoticeForm } from "../../notice-form";

export const metadata = { title: "Edit Notice" };

export default async function EditNoticePage({ params }: PageProps<"/o/[slug]/admin/notices/[id]/edit">) {
  const { slug, id } = await params;
  const { org } = await requireOrgAdmin(slug, "notices:edit", "page");
  const n = await db.notice.findFirst({ where: { id: Number(id) || 0, orgId: org.id }, include: { attachments: true } });
  if (!n) notFound();
  const files = await db.fileAsset.findMany({ where: { id: { in: n.attachments.map((a) => a.fileId) } } });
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
    </>
  );
}
