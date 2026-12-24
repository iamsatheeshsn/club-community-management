import { notFound } from "next/navigation";
import { MessagesSquare } from "lucide-react";
import { ThreadForm } from "@/components/forum-forms";
import { Card, Notice, PageHeader } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { adminEditThread } from "@/server/forums";
import { committeeOptions } from "../../../meetings/meeting-data";

export const metadata = { title: "Edit Discussion" };

export default async function EditThreadPage({ params }: PageProps<"/o/[slug]/admin/forums/[id]/edit">) {
  const { slug, id } = await params;
  const { org } = await requireOrgAdmin(slug, "forums:edit", "page");
  const t = await db.forumThread.findFirst({ where: { id: Number(id) || 0, orgId: org.id } });
  if (!t) notFound();
  const here = `/o/${slug}/admin/forums/${t.id}`;
  return (
    <>
      <PageHeader title="Edit Discussion" icon={MessagesSquare} subtitle={t.title} back={{ href: here, label: "Discussion" }} />
      {t.memberId && (
        <div className="mb-4">
          <Notice>{t.authorName} wrote this discussion, so its title and message can&apos;t be changed. You can choose who sees it.</Notice>
        </div>
      )}
      <Card className="p-5">
        <ThreadForm
          action={adminEditThread.bind(null, slug, t.id)}
          committees={await committeeOptions(org.id)}
          audienceOnly={!!t.memberId}
          cancelHref={here}
          values={{ title: t.title, body: t.body, audience: t.audienceType, committeeId: t.audienceRefId ? String(t.audienceRefId) : "" }}
        />
      </Card>
    </>
  );
}
