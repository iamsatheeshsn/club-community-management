import { PageHeader } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { audienceOptions } from "@/lib/audience";
import { addDays, dateInput, todayUTC } from "@/lib/format";
import { saveNotice } from "@/server/notices";
import { NoticeForm } from "../notice-form";

export const metadata = { title: "Create Notice" };

export default async function NewNoticePage({ params }: PageProps<"/o/[slug]/admin/notices/new">) {
  const { slug } = await params;
  const { org } = await requireOrgAdmin(slug, "notices:create", "page");
  const t = todayUTC();
  return (
    <>
      <PageHeader title="Create Notice / Announcement" subtitle="Publish a new notice or announcement for members." back={{ href: `/o/${slug}/admin/notices`, label: "Notices & Announcements" }} />
      <NoticeForm
        action={saveNotice.bind(null, slug, null)}
        audiences={await audienceOptions(org.id)}
        cancelHref={`/o/${slug}/admin/notices`}
        values={{ noticeDate: dateInput(t), publishDate: dateInput(t), validFrom: dateInput(t), validTo: dateInput(addDays(t, 14)), priority: "MEDIUM", audience: "ALL" }}
      />
    </>
  );
}
