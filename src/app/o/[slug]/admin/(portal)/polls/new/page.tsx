import { Vote } from "lucide-react";
import { PageHeader } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { audienceOptions } from "@/lib/audience";
import { addDays, dateInput, todayUTC } from "@/lib/format";
import { savePoll } from "@/server/polls";
import { PollForm } from "../poll-form";

export const metadata = { title: "Create Poll" };

export default async function NewPollPage({ params }: PageProps<"/o/[slug]/admin/polls/new">) {
  const { slug } = await params;
  const { org } = await requireOrgAdmin(slug, "polls:create", "page");
  const t = todayUTC();
  return (
    <>
      <PageHeader title="Create Poll" icon={Vote} subtitle="Ask a question, add the choices and pick who can vote." back={{ href: `/o/${slug}/admin/polls`, label: "Polls" }} />
      <PollForm
        action={savePoll.bind(null, slug, null)}
        audiences={await audienceOptions(org.id)}
        cancelHref={`/o/${slug}/admin/polls`}
        values={{ startDate: dateInput(t), endDate: dateInput(addDays(t, 7)), results: "AFTER_VOTE", audience: "ALL" }}
      />
    </>
  );
}
