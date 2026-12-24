import { MessagesSquare } from "lucide-react";
import { ThreadForm } from "@/components/forum-forms";
import { Card, PageHeader } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { adminStartThread } from "@/server/forums";
import { committeeOptions } from "../../meetings/meeting-data";

export const metadata = { title: "Start Discussion" };

export default async function NewThreadPage({ params }: PageProps<"/o/[slug]/admin/forums/new">) {
  const { slug } = await params;
  const { org, user } = await requireOrgAdmin(slug, "forums:create", "page");
  return (
    <>
      <PageHeader title="Start a Discussion" icon={MessagesSquare} subtitle={`Posting as ${user.name} (shown with an Admin badge)`} back={{ href: `/o/${slug}/admin/forums`, label: "Discussion Forums" }} />
      <Card className="p-5">
        <ThreadForm action={adminStartThread.bind(null, slug)} committees={await committeeOptions(org.id)} cancelHref={`/o/${slug}/admin/forums`} />
      </Card>
    </>
  );
}
