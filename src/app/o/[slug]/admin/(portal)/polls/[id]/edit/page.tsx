import { notFound } from "next/navigation";
import { Vote } from "lucide-react";
import { Notice, PageHeader } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { audienceOptions } from "@/lib/audience";
import { db } from "@/lib/db";
import { dateInput } from "@/lib/format";
import { savePoll } from "@/server/polls";
import { PollForm } from "../../poll-form";

export const metadata = { title: "Edit Poll" };

export default async function EditPollPage({ params }: PageProps<"/o/[slug]/admin/polls/[id]/edit">) {
  const { slug, id } = await params;
  const { org } = await requireOrgAdmin(slug, "polls:edit", "page");
  const poll = await db.poll.findFirst({ where: { id: Number(id) || 0, orgId: org.id }, include: { options: { orderBy: { sortOrder: "asc" } }, _count: { select: { votes: true } } } });
  if (!poll) notFound();
  const locked = poll._count.votes > 0;
  return (
    <>
      <PageHeader title="Edit Poll" icon={Vote} subtitle={poll.question} back={{ href: `/o/${slug}/admin/polls/${poll.id}`, label: "Poll results" }} />
      {locked && (
        <div className="mb-4">
          <Notice tone="amber">Members have already voted, so the options and choice type are locked. You can still change the wording, dates, audience and result settings.</Notice>
        </div>
      )}
      <PollForm
        action={savePoll.bind(null, slug, poll.id)}
        audiences={await audienceOptions(org.id)}
        cancelHref={`/o/${slug}/admin/polls/${poll.id}`}
        locked={locked}
        values={{
          question: poll.question,
          description: poll.description ?? "",
          options: poll.options.map((o) => o.text),
          multiple: poll.multiple,
          maxChoices: poll.maxChoices,
          anonymous: poll.anonymous,
          results: poll.results,
          startDate: dateInput(poll.startDate),
          endDate: dateInput(poll.endDate),
          audience: poll.audienceType === "ALL" ? "ALL" : `${poll.audienceType}:${poll.audienceRefId}`,
          published: poll.status === "PUBLISHED",
        }}
      />
    </>
  );
}
